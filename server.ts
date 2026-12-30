import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Health check endpoint
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Deduplication and in-flight lock for Fonnte WhatsApp Notification
  const recentWaDispatches = new Map<string, { timestamp: number; responseData: any }>();
  let isWaSendingInFlight = false;

  const pruneWaDispatches = () => {
    const now = Date.now();
    for (const [key, val] of recentWaDispatches.entries()) {
      if (now - val.timestamp > 10 * 60 * 1000) { // 10 minutes retention
        recentWaDispatches.delete(key);
      }
    }
  };

  // API Route for Fonnte WhatsApp Notification (Ensures single trigger, no duplicate sends)
  app.post("/api/notify-wa", async (req, res) => {
    try {
      const { message, force } = req.body;
      const FONNTE_TOKEN = "ZMmGJ6dN3ZB8qCNKUMMn";
      const DEFAULT_TARGET = "6285725766343,6282165053509,62895323091432,6281276267423";

      if (!message || typeof message !== "string") {
        return res.status(400).json({ success: false, error: "Pesan notifikasi kosong" });
      }

      if (!FONNTE_TOKEN) {
        console.error("FONNTE_TOKEN is not set");
        return res.status(500).json({ success: false, error: "Configuration error: FONNTE_TOKEN is missing" });
      }

      // Create a deterministic signature for the message
      const msgSignature = message.trim();
      const now = Date.now();
      const existing = recentWaDispatches.get(msgSignature);

      // Deduplication: If the identical message was sent in the last 60 seconds and not forced, return cached success
      if (!force && existing && (now - existing.timestamp < 60000)) {
        console.log("[WA NOTIF] Duplicate trigger suppressed (sent within last 60s):", msgSignature.slice(0, 40));
        return res.status(200).json({ 
          success: true, 
          deduplicated: true, 
          message: "Notifikasi sudah terkirim sebelumnya (deduplikasi aktif)", 
          data: existing.responseData 
        });
      }

      // Mutex lock: Prevent concurrent overlapping triggers from firing duplicate requests
      if (isWaSendingInFlight && !force) {
        console.log("[WA NOTIF] Another WA notification is currently in flight. Suppressing duplicate trigger.");
        return res.status(200).json({
          success: true,
          deduplicated: true,
          message: "Proses pengiriman notifikasi sedang berlangsung"
        });
      }

      isWaSendingInFlight = true;

      try {
        const response = await axios.post(
          "https://api.fonnte.com/send",
          {
            target: DEFAULT_TARGET,
            message: message,
            delay: "2",
            countryCode: "62", // Default to Indonesia
          },
          {
            headers: {
              Authorization: FONNTE_TOKEN,
            },
            timeout: 15000,
          }
        );

        recentWaDispatches.set(msgSignature, {
          timestamp: Date.now(),
          responseData: response.data
        });
        pruneWaDispatches();

        console.log("[WA NOTIF] Berhasil dikirim sekali ke Fonnte:", response.data);
        res.status(200).json({ success: true, deduplicated: false, data: response.data });
      } finally {
        isWaSendingInFlight = false;
      }
    } catch (error: any) {
      isWaSendingInFlight = false;
      console.error("WhatsApp Notification Error:", error.response?.data || error.message);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // In-memory cache and in-flight promise deduplication
  const sheetsCache: Record<string, { data: string, timestamp: number }> = {};
  const inFlightRequests = new Map<string, Promise<string>>();
  const CACHE_TTL = 30000; // 30 seconds fresh cache
  const STALE_MAX_AGE = 5 * 60 * 1000; // 5 minutes max stale retention
  const MAX_CACHE_ENTRIES = 30;

  const pruneSheetsCache = () => {
    const now = Date.now();
    const keys = Object.keys(sheetsCache);
    for (const key of keys) {
      if (now - sheetsCache[key].timestamp > STALE_MAX_AGE) {
        delete sheetsCache[key];
      }
    }
    const remainingKeys = Object.keys(sheetsCache);
    if (remainingKeys.length > MAX_CACHE_ENTRIES) {
      remainingKeys
        .sort((a, b) => sheetsCache[a].timestamp - sheetsCache[b].timestamp)
        .slice(0, remainingKeys.length - MAX_CACHE_ENTRIES)
        .forEach(k => delete sheetsCache[k]);
    }
  };

  // Clear cache endpoint
  app.post("/api/clear-cache", (req, res) => {
    const sheetCount = Object.keys(sheetsCache).length;
    for (const key in sheetsCache) {
      delete sheetsCache[key];
    }
    inFlightRequests.clear();
    console.log(`Cache cleared (${sheetCount} entries)`);
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, cleared: sheetCount, message: "Cache successfully cleared" });
  });

  // API Proxy Route for Google Sheets CSV (ultra-fast cloud-to-cloud connection with deduplication & stale fallback)
  app.get("/api/sheets-csv", async (req, res) => {
    const sheet = String(req.query.sheet || "DATABASE APPSCRIPT").trim();
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    const now = Date.now();

    // 1. Serve from memory cache if fresh and not force-refreshing
    if (!forceRefresh && sheetsCache[sheet] && (now - sheetsCache[sheet].timestamp < CACHE_TTL)) {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      res.setHeader("X-Cache", "HIT");
      return res.status(200).send(sheetsCache[sheet].data);
    }

    // 2. Helper to fetch raw CSV from Google Sheets with fallbacks
    const fetchFromGoogle = async (): Promise<string> => {
      const SHEET_ID = "1G7x3dtE2KFF338w6qdd4jrMkz-yrbThlzx5Vi0I8AqQ";
      const encSheet = encodeURIComponent(sheet);
      const urls = [
        `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encSheet}&_t=${Date.now()}`,
        `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&sheet=${encSheet}&_t=${Date.now()}`
      ];

      let lastErr: any = null;

      for (const url of urls) {
        try {
          const response = await axios.get(url, {
            timeout: 22000, // 22 seconds per attempt for large sheets
            responseType: "text",
            headers: {
              Accept: "text/csv, text/plain, */*",
              "Cache-Control": "no-cache",
              Pragma: "no-cache",
            },
          });
          if (
            response.status === 200 &&
            response.data &&
            typeof response.data === "string" &&
            !response.data.includes("<!DOCTYPE html>") &&
            !response.data.includes("<html")
          ) {
            return response.data;
          }
        } catch (e) {
          lastErr = e;
        }
      }

      throw lastErr || new Error(`Gagal mengambil data dari Google Sheets untuk sheet: ${sheet}`);
    };

    try {
      let csvPromise: Promise<string>;

      // Deduplicate concurrent in-flight requests for the same sheet
      if (!forceRefresh && inFlightRequests.has(sheet)) {
        csvPromise = inFlightRequests.get(sheet)!;
      } else {
        csvPromise = fetchFromGoogle();
        inFlightRequests.set(sheet, csvPromise);
      }

      try {
        const csvText = await csvPromise;
        // Update cache and prune stale entries
        sheetsCache[sheet] = { data: csvText, timestamp: Date.now() };
        pruneSheetsCache();

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.setHeader("X-Cache", forceRefresh ? "REFRESH" : "MISS");
        return res.status(200).send(csvText);
      } finally {
        if (inFlightRequests.get(sheet) === csvPromise) {
          inFlightRequests.delete(sheet);
        }
      }
    } catch (err: any) {
      console.warn(`Sheets fetch warning for [${sheet}]:`, err?.message || err);

      // Stale cache fallback: if previous data exists, serve it seamlessly!
      if (sheetsCache[sheet]?.data) {
        console.log(`Serving stale cached data for [${sheet}]`);
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.setHeader("X-Cache", "STALE-FALLBACK");
        return res.status(200).send(sheetsCache[sheet].data);
      }

      res.status(502).json({ 
        error: "Gagal mengambil data dari Google Sheets", 
        sheet, 
        details: err?.message || "Timeout / connection error" 
      });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith("index.html")) {
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        }
      }
    }));
    app.get("*", (req, res) => {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Fonnte target (hardcoded updated version v2)`);
  });
}

startServer();
