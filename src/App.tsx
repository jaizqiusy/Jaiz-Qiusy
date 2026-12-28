/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Trophy, 
  LayoutDashboard, 
  History as HistoryIcon, 
  Settings,
  Leaf,
  TrendingUp,
  DollarSign,
  Scale,
  RefreshCw,
  BarChart3,
  Package,
  Layers,
  Clock,
  Download,
  Zap
} from "lucide-react";
import { cn } from "./lib/utils";
import { 
  fetchSheetData, 
  fetchDowntimeData, 
  fetchOrderUrgentData, 
  fetchRealtimeTodayData,
  fetchGergajiData,
  clearClientCsvCache,
  DowntimeData, 
  OrderUrgentData,
  RealtimeTodayData,
  GergajiItemData
} from "./services/sheetService";

// Components
import Ranking from "./components/Ranking";
import Dashboard from "./components/Dashboard";
import History from "./components/History";
import Performance from "./components/Performance";
import Analysis from "./components/Analysis";
import Downtime from "./components/Downtime";
import OrderUrgent from "./components/OrderUrgent";
import RealtimeToday from "./components/RealtimeToday";
import RealtimeBottomBar from "./components/RealtimeBottomBar";
import GergajiBottomBar from "./components/GergajiBottomBar";
import { 
  sendWhatsAppNotification, 
  checkRendemenComplete, 
  isDateNotificationAlreadySent, 
  markDateNotificationSent 
} from "./services/notificationService";
import { 
  safeGetItem, 
  safeSetItem, 
  safeRemoveItem, 
  computeDataHash, 
  cleanupLegacyStorage,
  clearBrowserCaches
} from "./lib/safeStorage";
import { getLocalTodayDateStr, parseLocalYMD, formatIndoDate } from "./lib/dateUtils";
import bannerContainersIcon from "./assets/images/banner_containers_icon_1797572118805.jpg";
import bannerTimberIcon from "./assets/images/banner_timber_logs_icon_1797572119031.jpg";

export type Calculation = {
  id: string;
  date: string;
  machine: string;
  line: string;
  input: number;
  utama: number;
  yield_primary: number;
  turunan: number;
  yield_secondary: number;
  lokal: number;
  output: number; // total
  yield_total: number;
  yield: number; // alias for yield_total
  target: number;
  achievement: number;
  week: number;
  month: number;
  quartal: number;
  point: number;
  utama_non_pilot_ladder: number;
  timestamp: number;
};

const TABS = ["ranking", "dashboard", "realtime", "order", "analysis", "performance", "history", "downtime"] as const;
export type TabType = typeof TABS[number];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>("dashboard");
  const [history, setHistory] = useState<Calculation[]>(() => {
    try {
      const saved = safeGetItem("rendemen_history");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [downtime, setDowntime] = useState<DowntimeData[]>(() => {
    try {
      const saved = safeGetItem("rendemen_last_downtime_data");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [orderUrgent, setOrderUrgent] = useState<OrderUrgentData[]>(() => {
    try {
      const saved = safeGetItem("rendemen_last_order_data");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [realtimeData, setRealtimeData] = useState<RealtimeTodayData[]>(() => {
    try {
      const saved = safeGetItem("rendemen_last_realtime_data");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [gergajiData, setGergajiData] = useState<GergajiItemData[]>(() => {
    try {
      const saved = safeGetItem("rendemen_last_gergaji_data");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isRealtimeMinimized, setIsRealtimeMinimized] = useState(true);
  const [isGergajiMinimized, setIsGergajiMinimized] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncSuccess, setSyncSuccess] = useState<boolean>(false);
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalTodayDateStr());
  const [isUserPickedDate, setIsUserPickedDate] = useState<boolean>(false);

  const handleTabChange = (tab: TabType) => {
    if (tab !== "dashboard") {
      setIsRealtimeMinimized(true);
      setIsGergajiMinimized(true);
    }
    setActiveTab(tab);
  };

  const handleSwipe = (direction: number) => {
    const currentIndex = TABS.indexOf(activeTab);
    const nextIndex = currentIndex + direction;
    if (nextIndex >= 0 && nextIndex < TABS.length) {
      handleTabChange(TABS[nextIndex]);
    }
  };

  const filteredHistory = useMemo(() => history.filter(calc => {
    // Ensure both are in YYYY-MM-DD format for comparison
    const calcDate = calc.date.includes('T') ? getLocalTodayDateStr(new Date(calc.date)) : calc.date;
    return calcDate === selectedDate;
  }), [history, selectedDate]);

  const selectedDateRef = useRef(selectedDate);
  useEffect(() => {
    selectedDateRef.current = selectedDate;
  }, [selectedDate]);

  const isUserPickedDateRef = useRef(isUserPickedDate);
  useEffect(() => {
    isUserPickedDateRef.current = isUserPickedDate;
  }, [isUserPickedDate]);

  const lastKnownTodayRef = useRef<string>(getLocalTodayDateStr());
  const historyRef = useRef<Calculation[]>(history);
  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  const handleUserDateChange = useCallback((newDate: string) => {
    if (!newDate) return;
    const todayStr = getLocalTodayDateStr();
    const isManual = newDate !== todayStr;
    isUserPickedDateRef.current = isManual;
    setIsUserPickedDate(isManual);
    selectedDateRef.current = newDate;
    setSelectedDate(newDate);

    // Immediately sync Order Urgent to reflect the newly selected date (ignore stale responses)
    fetchOrderUrgentData(newDate, false)
      .then((res) => {
        if (selectedDateRef.current !== newDate) return;
        if (res && res.length > 0) {
          setOrderUrgent(res);
          const hash = computeDataHash(res);
          safeSetItem("rendemen_last_order_data", JSON.stringify(res));
          safeSetItem("rendemen_last_order_hash", hash);
          lastOrderHashRef.current = hash;
        }
      })
      .catch(() => {});
  }, []);

  const isSyncingRef = useRef(false);
  const lastSyncTimeRef = useRef<number>(0);
  const syncSuccessTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastDataHashRef = useRef<string>(safeGetItem("rendemen_last_data_hash") || "");
  const lastDowntimeHashRef = useRef<string>(safeGetItem("rendemen_last_downtime_hash") || "");
  const lastOrderHashRef = useRef<string>(safeGetItem("rendemen_last_order_hash") || "");
  const lastRealtimeHashRef = useRef<string>(safeGetItem("rendemen_last_realtime_hash") || "");
  const lastGergajiHashRef = useRef<string>(safeGetItem("rendemen_last_gergaji_hash") || "");

  const resolveAutoSelectedDate = useCallback((records: Calculation[], todayStr: string) => {
    if (isUserPickedDateRef.current || records.length === 0) return;

    const extractYMD = (d: string) => (d.includes("T") ? getLocalTodayDateStr(new Date(d)) : d);
    const activeRecords = records.filter(item => item.output > 0 || item.input > 0);
    const todayHasActive = activeRecords.some(item => extractYMD(item.date) === todayStr);

    if (todayHasActive) {
      if (selectedDateRef.current !== todayStr) {
        selectedDateRef.current = todayStr;
        setSelectedDate(todayStr);
      }
      return;
    }

    if (activeRecords.length > 0) {
      const sortedDates = Array.from(new Set(activeRecords.map(item => extractYMD(item.date)).filter(Boolean))).sort();
      const latestActiveDate = sortedDates[sortedDates.length - 1];
      const currentHasActive = activeRecords.some(item => extractYMD(item.date) === selectedDateRef.current);

      if (latestActiveDate && (!currentHasActive || latestActiveDate > selectedDateRef.current)) {
        selectedDateRef.current = latestActiveDate;
        setSelectedDate(latestActiveDate);
      }
    }
  }, []);

  const handleSync = useCallback(async (isAutoRefresh = false) => {
    if (isSyncingRef.current) return;

    const currentDateStr = getLocalTodayDateStr();
    const dayRolledOver = currentDateStr !== lastKnownTodayRef.current;
    if (dayRolledOver) {
      lastKnownTodayRef.current = currentDateStr;
      if (!isUserPickedDateRef.current) {
        selectedDateRef.current = currentDateStr;
        setSelectedDate(currentDateStr);
      }
    }

    if (isAutoRefresh && !dayRolledOver && Date.now() - lastSyncTimeRef.current < 15000) return;
    
    isSyncingRef.current = true;
    setIsSyncing(true);
    if (!isAutoRefresh) setSyncError(null);
    if (!isAutoRefresh) setSyncSuccess(false);

    try {
      // When in auto-today mode, always query Order Urgent using real today so it updates immediately when today's data arrives
      const targetDateStr = isUserPickedDateRef.current ? selectedDateRef.current : currentDateStr;
      const forceRefresh = !isAutoRefresh || dayRolledOver;

      if (forceRefresh) {
        clearClientCsvCache();
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 1500);
        try {
          await Promise.allSettled([
            clearBrowserCaches(),
            fetch('/api/clear-cache', { method: 'POST', signal: controller.signal })
          ]);
        } catch (_) {
          // ignore abort / offline
        } finally {
          clearTimeout(t);
        }
      }

      // fetchDowntimeData reuses DATABASE APPSCRIPT in-flight promise started by fetchSheetData(forceRefresh)
      const [data, downtimeDataRes, orderUrgentRes, realtimeRes, gergajiRes] = await Promise.all([
        fetchSheetData(forceRefresh).catch((err) => {
          console.warn("fetchSheetData warning:", err?.message || err);
          return [];
        }),
        fetchDowntimeData(false).catch(() => []),
        fetchOrderUrgentData(targetDateStr, forceRefresh).catch(() => []),
        fetchRealtimeTodayData(forceRefresh).catch(() => []),
        fetchGergajiData(forceRefresh).catch(() => [])
      ]);

      lastSyncTimeRef.current = Date.now();
      
      // Read previous cache states BEFORE updating storage
      const prevDataHash = lastDataHashRef.current || safeGetItem("rendemen_last_data_hash");
      const prevDowntimeStr = safeGetItem("rendemen_last_downtime_data");
      const prevDowntimeHash = lastDowntimeHashRef.current || safeGetItem("rendemen_last_downtime_hash");
      const prevOrderStr = safeGetItem("rendemen_last_order_data");
      const prevOrderHash = lastOrderHashRef.current || safeGetItem("rendemen_last_order_hash");
      const prevRealtimeCache = safeGetItem("rendemen_last_realtime_data");
      const prevRealtimeHash = lastRealtimeHashRef.current || safeGetItem("rendemen_last_realtime_hash");
      const prevGergajiStr = safeGetItem("rendemen_last_gergaji_data");
      const prevGergajiHash = lastGergajiHashRef.current || safeGetItem("rendemen_last_gergaji_hash");

      const currentDowntimeHash = computeDataHash(downtimeDataRes);
      const currentOrderHash = computeDataHash(orderUrgentRes);
      const currentRealtimeHash = computeDataHash(realtimeRes);
      const currentGergajiHash = computeDataHash(gergajiRes);

      if (downtimeDataRes.length === 0) {
        if (prevDowntimeStr) {
          try {
            const parsed = JSON.parse(prevDowntimeStr);
            if (parsed.length > 0) setDowntime(prev => (prev.length === 0 ? parsed : prev));
          } catch (_) {}
        }
      } else if (prevDowntimeHash !== currentDowntimeHash || !prevDowntimeStr) {
        safeSetItem("rendemen_last_downtime_data", JSON.stringify(downtimeDataRes));
        safeSetItem("rendemen_last_downtime_hash", currentDowntimeHash);
        lastDowntimeHashRef.current = currentDowntimeHash;
        setDowntime(downtimeDataRes);
      }

      if (orderUrgentRes.length === 0) {
        if (prevOrderStr) {
          try {
            const parsed = JSON.parse(prevOrderStr);
            if (parsed.length > 0) setOrderUrgent(prev => (prev.length === 0 ? parsed : prev));
          } catch (_) {}
        }
      } else if (prevOrderHash !== currentOrderHash || !prevOrderStr) {
        safeSetItem("rendemen_last_order_data", JSON.stringify(orderUrgentRes));
        safeSetItem("rendemen_last_order_hash", currentOrderHash);
        lastOrderHashRef.current = currentOrderHash;
        setOrderUrgent(orderUrgentRes);
      }

      if (realtimeRes.length === 0) {
        if (prevRealtimeCache) {
          try {
            const parsed = JSON.parse(prevRealtimeCache);
            if (parsed.length > 0) setRealtimeData(prev => (prev.length === 0 ? parsed : prev));
          } catch (_) {}
        }
      } else if (prevRealtimeHash !== currentRealtimeHash || !prevRealtimeCache) {
        safeSetItem("rendemen_last_realtime_data", JSON.stringify(realtimeRes));
        safeSetItem("rendemen_last_realtime_hash", currentRealtimeHash);
        lastRealtimeHashRef.current = currentRealtimeHash;
        setRealtimeData(realtimeRes);
      }

      if (gergajiRes.length === 0) {
        if (prevGergajiStr) {
          try {
            const parsed = JSON.parse(prevGergajiStr);
            if (parsed.length > 0) setGergajiData(prev => (prev.length === 0 ? parsed : prev));
          } catch (_) {}
        }
      } else if (prevGergajiHash !== currentGergajiHash || !prevGergajiStr) {
        safeSetItem("rendemen_last_gergaji_data", JSON.stringify(gergajiRes));
        safeSetItem("rendemen_last_gergaji_hash", currentGergajiHash);
        lastGergajiHashRef.current = currentGergajiHash;
        setGergajiData(gergajiRes);
      }
      
      if (data.length === 0) {
        // If we already have history from cache, keep it smoothly
        if (!isAutoRefresh && historyRef.current.length === 0) {
          setSyncError("Tidak ada data ditemukan di Google Sheet.");
        }
        setIsSyncing(false);
        isSyncingRef.current = false;
        return;
      }

      // Compute lightweight signatures/hashes instead of saving multi-megabyte raw JSON
      const currentDataHash = computeDataHash(data);
      
      const todayDateStr = getLocalTodayDateStr(); // YYYY-MM-DD local
      if (isAutoRefresh && !dayRolledOver && prevDataHash === currentDataHash && prevDowntimeHash === currentDowntimeHash && prevRealtimeHash === currentRealtimeHash) {
        // Still ensure auto selectedDate stays aligned with latest active date
        resolveAutoSelectedDate(historyRef.current, todayDateStr);
        setLastSync(new Date().toLocaleString("id-ID", { 
          day: '2-digit', 
          month: '2-digit', 
          year: 'numeric', 
          hour: '2-digit', 
          minute: '2-digit' 
        }));
        setIsSyncing(false);
        isSyncingRef.current = false;
        return; // No changes detected
      }
      
      // Save compact hashes (few bytes) and purge legacy oversized raw data
      safeSetItem("rendemen_last_data_hash", currentDataHash);
      safeSetItem("rendemen_last_downtime_hash", currentDowntimeHash);
      safeSetItem("rendemen_last_realtime_hash", currentRealtimeHash);
      lastDataHashRef.current = currentDataHash;
      lastDowntimeHashRef.current = currentDowntimeHash;
      lastRealtimeHashRef.current = currentRealtimeHash;
      safeRemoveItem("rendemen_last_raw_data");

      const mappedHistory: Calculation[] = data.map(item => ({
        id: `sheet-${item.tanggal}-${item.mesin}-${item.input}-${item.output}`,
        date: item.tanggal || todayDateStr,
        machine: item.mesin,
        line: item.line,
        input: item.input,
        utama: item.utama,
        yield_primary: item.yield_primary,
        turunan: item.turunan,
        yield_secondary: item.yield_secondary,
        lokal: item.lokal,
        output: item.output,
        yield_total: item.yield_total,
        yield: item.yield_total,
        target: item.target,
        achievement: item.achievement,
        week: item.week,
        month: item.month,
        quartal: item.quartal,
        point: item.point,
        utama_non_pilot_ladder: item.utama_non_pilot_ladder || 0,
        timestamp: item.tanggal ? parseLocalYMD(item.tanggal).getTime() : Date.now()
      }));
      
      const manualEntries = historyRef.current.filter(p => !p.id.startsWith('sheet-'));
      const merged = [...mappedHistory, ...manualEntries].sort((a, b) => b.timestamp - a.timestamp);
      historyRef.current = merged;
      setHistory(merged);
      resolveAutoSelectedDate(merged, todayDateStr);

      if (!isAutoRefresh) setSyncSuccess(true);
      
      // Inisialisasi riwayat lampau sekali saja agar data lama tidak terkirim ulang
      const isWaHistoryInit = safeGetItem("rendemen_wa_init_history");
      if (!isWaHistoryInit) {
        safeSetItem("rendemen_wa_init_history", "true");
        mappedHistory.forEach(item => {
          if (item.date && item.date < todayDateStr) {
            safeSetItem(`rendemen_wa_sent_${item.date}`, "true");
          }
        });
      }

      // Logika Notifikasi WA Rendemen:
      // Hanya terkirim SEKALI ke nomor WA terdaftar ketika data rendemen SEMUA MESIN sudah terisi dari database pada drive
      const datesToCheck: string[] = [todayDateStr];
      const recentUniqueDates = Array.from(new Set(mappedHistory.map(m => m.date).filter(Boolean))).sort().reverse();
      if (recentUniqueDates[0] && !datesToCheck.includes(recentUniqueDates[0])) {
        datesToCheck.push(recentUniqueDates[0]);
      }

      for (const dCandidate of datesToCheck) {
        const rendemenStatus = checkRendemenComplete(mappedHistory, dCandidate);
        if (rendemenStatus.isComplete) {
          const alreadySent = isDateNotificationAlreadySent(dCandidate);
          if (!alreadySent) {
            console.log(`[WA NOTIF] Rendemen semua mesin (${rendemenStatus.totalMachines} unit) sudah terisi lengkap untuk tanggal ${dCandidate}. Mengirim notifikasi sekali...`);
            markDateNotificationSent(dCandidate);
            safeSetItem("rendemen_last_daily_notif_date", dCandidate);
            
            sendWhatsAppNotification(mappedHistory, dCandidate)
              .then(() => {
                console.log(`[WA NOTIF] Notifikasi WA berhasil dikirim untuk tanggal ${dCandidate}`);
              })
              .catch(e => {
                console.error("[WA NOTIF] Error saat mengirim notifikasi WA:", e);
              });
            break;
          }
        }
      }
      
      setLastSync(new Date().toLocaleString("id-ID", { 
        day: '2-digit', 
        month: '2-digit', 
        year: 'numeric', 
        hour: '2-digit', 
        minute: '2-digit' 
      }));
      
      if (!isAutoRefresh) {
        if (syncSuccessTimeoutRef.current) clearTimeout(syncSuccessTimeoutRef.current);
        syncSuccessTimeoutRef.current = setTimeout(() => {
          setSyncSuccess(false);
          syncSuccessTimeoutRef.current = null;
        }, 3000);
      }
    } catch (err: any) {
      console.error("Sync Error:", err?.message || err);
      if (!isAutoRefresh) {
        let message = err?.message || "Gagal sinkronisasi data.";
        if (message === "Failed to fetch") {
          message = "Gagal terhubung ke Google Sheets. Pastikan Sheet sudah di-share (Anyone with the link can view) dan koneksi internet stabil.";
        }
        setSyncError(message);
      }
    } finally {
      setIsSyncing(false);
      isSyncingRef.current = false;
    }
  }, [resolveAutoSelectedDate]);

  // Automatic Sync & Polling (Interval 45s + Window Focus + Tab Visibility + Online event)
  useEffect(() => {
    // Initial fetch on mount
    handleSync(true);
    
    // Polling interval every 45 seconds to avoid Google Sheets rate limiting
    const interval = setInterval(() => {
      handleSync(true);
    }, 45000);

    // Auto-refresh when user returns to window/tab
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        handleSync(true);
      }
    };

    const handleFocus = () => {
      handleSync(true);
    };

    const handleOnline = () => {
      handleSync(true);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("online", handleOnline);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("online", handleOnline);
    };
  }, [handleSync]);

  const [lastSync, setLastSync] = useState<string | null>(() => safeGetItem("rendemen_last_sync"));
  const hasMountedHistorySaveRef = useRef(false);

  // Clean up legacy bloated localStorage keys once on mount and clear timers on unmount
  useEffect(() => {
    cleanupLegacyStorage();
    return () => {
      if (syncSuccessTimeoutRef.current) {
        clearTimeout(syncSuccessTimeoutRef.current);
        syncSuccessTimeoutRef.current = null;
      }
    };
  }, []);

  // Save history to localStorage safely whenever it changes (skip redundant initial mount write)
  useEffect(() => {
    if (!hasMountedHistorySaveRef.current) {
      hasMountedHistorySaveRef.current = true;
      return;
    }
    try {
      // Keep offline cache compact (< 300KB) by saving manual entries and active records
      const offlineHistory = history
        .filter(item => !item.id.startsWith("sheet-") || item.output > 0 || item.input > 0)
        .slice(0, 400);
      safeSetItem("rendemen_history", JSON.stringify(offlineHistory));
    } catch (e) {
      console.warn("Storage quota handling for rendemen_history", e);
    }
  }, [history]);

  useEffect(() => {
    if (lastSync) safeSetItem("rendemen_last_sync", lastSync);
  }, [lastSync]);

  const addCalculation = (calc: Omit<Calculation, "id" | "date" | "timestamp">) => {
    const newCalc: Calculation = {
      ...calc,
      id: Math.random().toString(36).slice(2, 11),
      date: getLocalTodayDateStr(),
      timestamp: Date.now(),
    };
    setHistory(prev => [newCalc, ...prev]);
  };

  const deleteCalculation = (id: string) => {
    setHistory(prev => prev.filter(c => c.id !== id));
  };

  return (
    <div className={cn(
      "h-[100dvh] w-full text-[#1a1a1a] font-sans flex flex-col max-w-md mx-auto shadow-2xl relative overflow-hidden",
      activeTab === "dashboard"
        ? "bg-[#E6ECFA]"
        : "bg-[#F4F7FE]"
    )}>
      {/* Beranda Background Image */}
      {activeTab === "dashboard" && (
        <div className="absolute inset-0 z-0 pointer-events-none select-none overflow-hidden">
          <img
            src="/assets/aistudio/building-hero_654eddcc.jpg"
            alt="Latar Belakang Pabrik Sawmill"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-white/35 via-[#EEF3FC]/25 to-[#0F172A]/25" />
        </div>
      )}
      {/* Header */}
      <header className={cn(
        "relative shrink-0 transition-colors duration-300",
        activeTab === "dashboard"
          ? "bg-transparent text-[#0F172A] px-3.5 pt-[max(0.85rem,env(safe-area-inset-top))] pb-2 z-20"
          : activeTab === "ranking"
          ? "bg-[#0C1524] text-white px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 z-20 shadow-[0_4px_20px_rgba(0,0,0,0.1)]"
          : activeTab === "realtime"
          ? "bg-[#0C1524] text-white px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 z-20 border-b border-emerald-900/30 shadow-[0_4px_20px_rgba(0,0,0,0.1)]"
          : activeTab === "analysis" || activeTab === "order"
          ? "bg-gradient-to-b from-[#311B92] to-[#512DA8] text-white px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 rounded-b-2xl z-20 shadow-[0_4px_20px_rgba(0,0,0,0.1)]" 
          : "bg-gradient-to-b from-[#311B92] to-[#512DA8] text-white px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-12 z-0 shadow-[0_4px_20px_rgba(0,0,0,0.1)]"
      )}>
        {activeTab === "analysis" ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="bg-white/10 p-1 rounded-lg backdrop-blur-sm border border-white/20">
                <BarChart3 size={16} className="text-white" />
              </div>
              <div>
                <h1 className="text-xs font-black tracking-tight uppercase leading-none">RENDEMENKU</h1>
                <p className="text-[9px] font-bold text-indigo-300 uppercase tracking-widest mt-0.5 whitespace-nowrap">Review Harian</p>
              </div>
            </div>
            
            <div className="bg-white/10 px-2.5 py-1 rounded-lg border border-white/10 flex items-center justify-center backdrop-blur-sm">
              <span className="text-[10px] font-black text-white uppercase tracking-wider">
                {formatIndoDate(selectedDate, { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase()}
              </span>
            </div>

            <button 
              onClick={() => handleSync(false)}
              disabled={isSyncing}
              className={cn(
                "p-1.5 text-white/70 hover:text-white transition-all rounded-full hover:bg-white/10 flex items-center justify-center",
                isSyncing && "animate-spin text-white"
              )}
            >
              <RefreshCw size={14} />
            </button>
          </div>
        ) : activeTab === "order" ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="bg-white/10 p-1 rounded-lg backdrop-blur-sm border border-white/20">
                <Package size={16} className="text-white" />
              </div>
              <div>
                <h1 className="text-xs font-black tracking-tight uppercase leading-none">RENDEMENKU</h1>
                <p className="text-[9px] font-bold text-indigo-300 uppercase tracking-widest mt-0.5 whitespace-nowrap">Order Urgent</p>
              </div>
            </div>
            
            <div className="bg-white/10 px-2.5 py-1 rounded-lg border border-white/10 flex items-center justify-center backdrop-blur-sm">
              <span className="text-[10px] font-black text-white uppercase tracking-wider">
                {orderUrgent.length > 0 && orderUrgent[0].todayLabel
                  ? orderUrgent[0].todayLabel.toUpperCase()
                  : formatIndoDate(selectedDate, { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase()}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button 
                onClick={() => window.dispatchEvent(new CustomEvent('download-order-jpg'))}
                className="p-1.5 text-white/80 hover:text-white transition-all rounded-full hover:bg-white/10 flex items-center justify-center active:scale-95"
                title="Download JPG Data Terkini"
              >
                <Download size={14} />
              </button>
              <button 
                onClick={() => handleSync(false)}
                disabled={isSyncing}
                className={cn(
                  "p-1.5 text-white/70 hover:text-white transition-all rounded-full hover:bg-white/10 flex items-center justify-center",
                  isSyncing && "animate-spin text-white"
                )}
                title="Sinkronisasi Data"
              >
                <RefreshCw size={14} />
              </button>
            </div>
          </div>
        ) : activeTab === "realtime" ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="bg-emerald-500/20 p-1.5 rounded-lg border border-emerald-500/30">
                <Zap size={16} className="text-emerald-400 fill-emerald-400" />
              </div>
              <div>
                <h1 className="text-xs font-black tracking-tight uppercase leading-none text-white">RENDEMENKU</h1>
                <p className="text-[9px] font-bold text-emerald-400 uppercase tracking-widest mt-0.5 whitespace-nowrap">Realtime Setengah Hari</p>
              </div>
            </div>
            
            <div className="bg-white/10 px-2.5 py-1 rounded-lg border border-white/10 flex items-center justify-center backdrop-blur-sm">
              <span className="text-[10px] font-black text-emerald-300 uppercase tracking-wider">
                {realtimeData.length > 0 && realtimeData[0].tanggal ? realtimeData[0].tanggal : "Hari Ini"}
              </span>
            </div>

            <button 
              onClick={() => handleSync(false)}
              disabled={isSyncing}
              className={cn(
                "p-1.5 text-white/70 hover:text-white transition-all rounded-full hover:bg-white/10 flex items-center justify-center",
                isSyncing && "animate-spin text-white"
              )}
              title="Perbarui Data Realtime"
            >
              <RefreshCw size={14} />
            </button>
          </div>
        ) : activeTab === "ranking" ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="bg-amber-500/10 p-1.5 rounded-lg border border-amber-500/20">
                <Trophy size={16} className="text-amber-500" />
              </div>
              <div>
                <h1 className="text-[14px] font-black tracking-wide text-white">Leaderboard Operator</h1>
              </div>
            </div>
            <div className="bg-indigo-950/50 px-2 py-1 rounded-md border border-indigo-900/50">
              <span className="text-[9px] font-bold text-indigo-300 uppercase tracking-wider">
                {new Date().toLocaleDateString("id-ID", { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase()}
              </span>
            </div>
          </div>
        ) : activeTab === "dashboard" ? (
          <div className="space-y-2.5">
            {/* Top Brand Card */}
            <div className="bg-white/85 backdrop-blur-md rounded-[22px] px-3.5 py-2.5 shadow-[0_8px_24px_rgba(15,23,42,0.12)] border border-white/80 flex items-center justify-between text-left">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-white shadow-[0_2px_10px_rgba(15,23,42,0.08)] border border-slate-100 flex items-center justify-center p-2 shrink-0">
                  <div className="flex items-end gap-1 h-full w-full">
                    <div className="w-1/3 bg-[#22C55E] h-[48%] rounded-t-[3px]" />
                    <div className="w-1/3 bg-[#3B82F6] h-[85%] rounded-t-[3px]" />
                    <div className="w-1/3 bg-[#FBBF24] h-[66%] rounded-t-[3px]" />
                  </div>
                </div>
                <h1 className="text-[19px] font-black tracking-tight text-[#0F172A] uppercase">
                  RENDEMENKU
                </h1>
              </div>

              <button 
                onClick={() => handleSync(false)}
                disabled={isSyncing}
                className={cn(
                  "p-2 text-[#2563EB] hover:bg-blue-50 transition-all rounded-full flex items-center justify-center active:scale-95",
                  isSyncing && "animate-spin"
                )}
                title={lastSync ? `Terakhir Sinkron: ${lastSync}` : "Sinkronisasi Data"}
              >
                <RefreshCw size={21} strokeWidth={2.3} />
              </button>
            </div>

            {/* Soft Lavender-Blue Slogan Banner */}
            <div className="bg-gradient-to-r from-[#D7E2FD]/85 via-[#E1DDFD]/85 to-[#D4E2FD]/85 backdrop-blur-md rounded-[22px] px-3.5 py-2.5 shadow-[0_8px_22px_rgba(15,23,42,0.12)] border border-white/80 relative overflow-hidden flex items-center justify-between gap-2 h-[70.28px]">
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none opacity-45"
                viewBox="0 0 400 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path d="M0,70 C110,20 220,105 400,35 L400,100 L0,100 Z" fill="#ffffff" fillOpacity="0.4" />
              </svg>

              {/* Left Item */}
              <div className="relative z-10 flex flex-col items-center shrink-0">
                <div className="w-11 h-11 rounded-2xl overflow-hidden shadow-sm border-2 border-white/80 bg-white">
                  <img 
                    src={bannerContainersIcon} 
                    alt="24 Container"
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="text-[10px] font-black text-[#0F172A] mt-1 tracking-tight">24 CONT</span>
              </div>

              {/* Center Slogan */}
              <p className="relative z-10 text-[15px] font-black text-[#1E293B] text-center leading-snug tracking-wide max-w-[190px]">
                Per <span className="text-orange-600">KUWAT</span> Sinergi Wujudkan Transformasi
              </p>

              {/* Right Item */}
              <div className="relative z-10 flex flex-col items-center shrink-0">
                <div className="w-11 h-11 rounded-2xl overflow-hidden shadow-sm border-2 border-white/80 bg-white">
                  <img 
                    src={bannerTimberIcon} 
                    alt="890 M3 Timber"
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="text-[10px] font-black text-[#0F172A] mt-1 tracking-tight">890 M3</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="flex items-center gap-3">
              <div className="bg-white p-1.5 rounded-lg shadow-lg">
                <div className="w-8 h-8 bg-white flex items-center justify-center">
                  <div className="flex items-end gap-0.5 h-full w-full p-1">
                    <div className="w-1/3 bg-green-500 h-[40%]" />
                    <div className="w-1/3 bg-blue-500 h-[80%]" />
                    <div className="w-1/3 bg-yellow-500 h-[60%]" />
                  </div>
                </div>
              </div>
              <h1 className="text-2xl font-black tracking-tight uppercase">RENDEMENKU</h1>
            </div>
            
            <div className="flex items-center gap-4">
              {/* Container Icon - Left of Slogan */}
              <div className="flex flex-col items-center">
                <div className="bg-white/20 p-0.5 rounded-lg backdrop-blur-sm border border-white/10 overflow-hidden">
                  <img 
                    src={bannerContainersIcon} 
                    alt="Container"
                    className="w-6 h-6 object-cover rounded-md"
                  />
                </div>
                <span className="text-[7px] font-black mt-0.5">24 CONT</span>
              </div>

              <p className="text-[10px] font-bold leading-tight opacity-95 max-w-[200px] tracking-wider">
                Per <span className="text-orange-400 font-black">KUWAT</span> Sinergi Wujudkan Transformasi
              </p>

              {/* Wood Pile Icon - Right of Slogan */}
              <div className="flex flex-col items-center">
                <div className="bg-white/20 p-0.5 rounded-lg backdrop-blur-sm border border-white/10 overflow-hidden">
                  <img 
                    src={bannerTimberIcon} 
                    alt="Wood"
                    className="w-6 h-6 object-cover rounded-md"
                  />
                </div>
                <span className="text-[7px] font-black mt-0.5">890 M3</span>
              </div>
            </div>

            <div className="absolute top-6 right-4 flex items-center gap-3">
              {lastSync && (
                <div className="hidden sm:flex flex-col items-end">
                  <span className="text-[8px] font-bold opacity-60 uppercase tracking-tighter">Terakhir Sinkron</span>
                  <span className="text-[9px] font-black">{lastSync}</span>
                </div>
              )}
              <button 
                onClick={() => handleSync(false)}
                disabled={isSyncing}
                className={cn(
                  "p-2 text-white/70 hover:text-white transition-all rounded-full hover:bg-white/10 flex items-center gap-2",
                  isSyncing && "animate-spin text-white"
                )}
              >
                <RefreshCw size={20} />
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className={cn(
        "flex-1 relative z-10 flex flex-col min-h-0",
        activeTab === "dashboard"
          ? "overflow-y-auto pb-36 px-3.5 pt-1"
          : activeTab === "analysis" || activeTab === "order"
          ? "pt-2 pb-[max(5rem,calc(env(safe-area-inset-bottom)+4.2rem))] px-2 mt-0 h-full overflow-hidden" 
          : activeTab === "ranking"
          ? "pt-0 pb-[max(5rem,calc(env(safe-area-inset-bottom)+4.2rem))] px-0 mt-0 h-full overflow-hidden bg-[#0C1524]"
          : activeTab === "realtime"
          ? "pt-0 pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+4.5rem))] px-0 mt-0 h-full overflow-y-auto bg-[#0C1524]"
          : "overflow-y-auto pb-32 px-4 -mt-6"
      )}>
        {syncError && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-4 p-3 bg-red-50 border border-red-100 rounded-xl text-red-600 text-xs font-medium flex items-center justify-between"
          >
            <span>⚠️ {syncError}</span>
            <button onClick={() => setSyncError(null)} className="font-bold">X</button>
          </motion.div>
        )}

        {syncSuccess && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mb-4 p-3 bg-green-50 border border-green-100 rounded-xl text-green-600 text-xs font-medium flex items-center justify-between"
          >
            <span>✅ Sinkronisasi berhasil! Data diperbarui.</span>
            <button onClick={() => setSyncSuccess(false)} className="font-bold">X</button>
          </motion.div>
        )}
        
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.2 }}
          drag={activeTab === "realtime" || activeTab === "order" || activeTab === "analysis" ? false : "x"}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.2}
          onDragEnd={(_, info) => {
            if (activeTab === "realtime" || activeTab === "order" || activeTab === "analysis") return;
            if (info.offset.x > 100) handleSwipe(-1);
            else if (info.offset.x < -100) handleSwipe(1);
          }}
          className="min-h-full"
        >
          {activeTab === "ranking" && <Ranking history={history} />}
          {activeTab === "dashboard" && (
            <Dashboard 
              history={history} 
              filteredHistory={filteredHistory}
              selectedDate={selectedDate}
              onDateChange={handleUserDateChange}
              onTabChange={handleTabChange}
            />
          )}
          {activeTab === "realtime" && (
            <RealtimeToday 
              data={realtimeData}
              onRefresh={() => handleSync(false)}
              isSyncing={isSyncing}
              lastSync={lastSync}
            />
          )}
          {activeTab === "history" && <History history={history} selectedDate={selectedDate} onDelete={deleteCalculation} />}
          {activeTab === "performance" && <Performance history={history} selectedDate={selectedDate} />}
          {activeTab === "analysis" && <Analysis history={history} selectedDate={selectedDate} />}
          {activeTab === "downtime" && <Downtime downtimeList={downtime} selectedDate={selectedDate} />}
          {activeTab === "order" && <OrderUrgent orderList={orderUrgent} selectedDate={selectedDate} lastSync={lastSync} />}
        </motion.div>
      </main>

      {/* Realtime Bottom Bar (Balon Mengambang Simbol Petir di kanan bawah) */}
      <RealtimeBottomBar 
        data={realtimeData}
        onOpenRealtime={() => handleTabChange("realtime")}
        isVisible={activeTab === "dashboard"}
        isMinimized={isRealtimeMinimized}
        onToggleMinimize={(min) => {
          setIsRealtimeMinimized(min);
          if (!min) setIsGergajiMinimized(true);
        }}
        bottomClass="bottom-[4.4rem]"
      />

      {/* Ganti Gergaji Bottom Bar (Balon Mengambang Simbol Gergaji di kiri bawah) */}
      <GergajiBottomBar 
        data={gergajiData}
        selectedDate={selectedDate}
        autoFollowToday={!isUserPickedDate}
        isVisible={activeTab === "dashboard"}
        isMinimized={isGergajiMinimized}
        onToggleMinimize={(min) => {
          setIsGergajiMinimized(min);
          if (!min) setIsRealtimeMinimized(true);
        }}
        minimizedPosition="left"
        bottomClass="bottom-[4.4rem]"
      />

      {/* Bottom Navigation */}
      <nav className="absolute bottom-0 left-0 right-0 w-full bg-white/90 backdrop-blur-md border-t border-gray-100 grid grid-cols-8 items-center z-20 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1 px-0.5 text-center">
        <NavButton 
          active={activeTab === "ranking"} 
          onClick={() => handleTabChange("ranking")}
          icon={<Trophy size={16} className="sm:w-5 sm:h-5 mx-auto" />}
          label="Ranking"
        />
        <NavButton 
          active={activeTab === "dashboard"} 
          onClick={() => handleTabChange("dashboard")}
          icon={<LayoutDashboard size={16} className="sm:w-5 sm:h-5 mx-auto" />}
          label="Beranda"
        />
        <NavButton 
          active={activeTab === "realtime"} 
          onClick={() => handleTabChange("realtime")}
          icon={
            <div className="relative inline-block">
              <Zap size={16} className={cn("sm:w-5 sm:h-5 mx-auto transition-transform", activeTab === "realtime" ? "fill-emerald-600 text-emerald-600 scale-110" : "text-amber-500 fill-amber-500/50")} />
              <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-emerald-500" />
            </div>
          }
          label="Realtime"
        />
        <NavButton 
          active={activeTab === "order"} 
          onClick={() => handleTabChange("order")}
          icon={<Package size={16} className="sm:w-5 sm:h-5 mx-auto" />}
          label="Order"
        />
        <NavButton 
          active={activeTab === "analysis"} 
          onClick={() => handleTabChange("analysis")}
          icon={<BarChart3 size={16} className="sm:w-5 sm:h-5 mx-auto" />}
          label="Review"
        />
        <NavButton 
          active={activeTab === "performance"} 
          onClick={() => handleTabChange("performance")}
          icon={<TrendingUp size={16} className="sm:w-5 sm:h-5 mx-auto" />}
          label="Performa"
        />
        <NavButton 
          active={activeTab === "history"} 
          onClick={() => handleTabChange("history")}
          icon={<HistoryIcon size={16} className="sm:w-5 sm:h-5 mx-auto" />}
          label="Rekap"
        />
        <NavButton 
          active={activeTab === "downtime"} 
          onClick={() => handleTabChange("downtime")}
          icon={<Clock size={16} className="sm:w-5 sm:h-5 mx-auto" />}
          label="Downtime"
        />
      </nav>
    </div>
  );
}

function NavButton({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "relative flex flex-col items-center justify-center gap-0.5 pb-1.5 pt-2 w-full min-w-0 transition-all duration-200 z-10",
        active ? "text-[#16A34A]" : "text-slate-400 hover:text-slate-600"
      )}
    >
      <div className="p-0.5">
        {icon}
      </div>
      <span className="text-[7.5px] sm:text-[9px] font-black uppercase tracking-wider truncate max-w-full px-0.5 text-center">{label}</span>
      {active && (
        <motion.div 
          layoutId="nav-pill"
          className="h-[3px] w-7 rounded-full bg-[#22C55E] mt-0.5"
          transition={{ type: "spring", bounce: 0.2, duration: 0.5 }}
        />
      )}
    </button>
  );
}
