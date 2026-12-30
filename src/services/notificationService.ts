import axios from "axios";
import { Calculation } from "../App";
import { DowntimeData } from "./sheetService";
import { getLocalTodayDateStr, formatIndoDate } from "../lib/dateUtils";
import { safeGetItem, safeSetItem } from "../lib/safeStorage";

export interface RendemenCompletionStatus {
  isComplete: boolean;
  targetDate: string;
  totalMachines: number;
  filledMachines: number;
  missingMachines: string[];
  totalInput: number;
  totalOutput: number;
  avgRendemen: number;
}

// 11 Mesin rendemen pada Beranda Utama (BS 1 s/d BS 8, Poni A, Poni B, Breakdown)
export const BERANDA_MACHINES = [
  { id: "BS 1", label: "BS 1", match: (m: string) => /^BS\s*1$/i.test(m) || /^BS1$/i.test(m) },
  { id: "BS 2", label: "BS 2", match: (m: string) => /^BS\s*2$/i.test(m) || /^BS2$/i.test(m) },
  { id: "BS 3", label: "BS 3", match: (m: string) => /^BS\s*3$/i.test(m) || /^BS3$/i.test(m) },
  { id: "BS 4", label: "BS 4", match: (m: string) => /^BS\s*4$/i.test(m) || /^BS4$/i.test(m) },
  { id: "BS 5", label: "BS 5", match: (m: string) => /^BS\s*5$/i.test(m) || /^BS5$/i.test(m) },
  { id: "BS 6", label: "BS 6", match: (m: string) => /^BS\s*6$/i.test(m) || /^BS6$/i.test(m) },
  { id: "BS 7", label: "BS 7", match: (m: string) => /^BS\s*7$/i.test(m) || /^BS7$/i.test(m) },
  { id: "BS 8", label: "BS 8", match: (m: string) => /^BS\s*8$/i.test(m) || /^BS8$/i.test(m) },
  { id: "PONI A", label: "Poni A", match: (m: string) => /^PONI\s*A$/i.test(m) || /^PONIA$/i.test(m) || /^PONI_A$/i.test(m) },
  { id: "PONI B", label: "Poni B", match: (m: string) => /^PONI\s*B$/i.test(m) || /^PONIB$/i.test(m) || /^PONI_B$/i.test(m) },
  { id: "BREAKDOWN", label: "Breakdown", match: (m: string) => /^BREAKDOWN$/i.test(m) || /^BREAK$/i.test(m) || /^BD$/i.test(m) }
];

function normalizeDateStr(dateStr: string): string {
  if (!dateStr) return "";
  return (dateStr.includes("T") ? dateStr.split("T")[0] : dateStr).trim();
}

/**
 * Mengecek apakah nama mesin termasuk BS 1 sampai BS 8.
 */
export function isBS1To8Machine(machine: string): boolean {
  const norm = String(machine || "").replace(/[\s._-]+/g, "").toUpperCase();
  return /^BS[1-8]$/.test(norm);
}

/**
 * Menghitung Total Input, Total Output, Total Utama, dan Rendemen Utama
 * MURNI dari mesin BS 1 sampai BS 8 (tanpa Poni A, Poni B, atau Breakdown).
 */
export function calculateBS1To8Totals(dateRecords: Calculation[]) {
  const bsRecords = dateRecords.filter(item => isBS1To8Machine(item.machine));
  const totalInput = bsRecords.reduce((acc, curr) => acc + (Number(curr.input) || 0), 0);
  const totalOutput = bsRecords.reduce((acc, curr) => acc + (Number(curr.output) || 0), 0);
  const totalUtama = bsRecords.reduce((acc, curr) => acc + (Number(curr.utama) || 0), 0);
  const avgRendemen = totalInput > 0 ? (totalUtama / totalInput) * 100 : 0;

  return {
    bsRecords,
    totalInput,
    totalOutput,
    totalUtama,
    avgRendemen
  };
}

/**
 * Memeriksa apakah data rendemen untuk SEMUA MESIN pada BERANDA UTAMA (11 mesin)
 * sudah ada datanya (input > 0 atau output > 0) dari database Google Drive.
 * Mengabaikan seluruh data lain (order, realtime, performa, downtime, ganti gergaji).
 */
export function checkRendemenComplete(
  data: Calculation[], 
  targetDate: string
): RendemenCompletionStatus {
  const normalizedTarget = normalizeDateStr(targetDate);
  const dateRecords = data.filter(item => normalizeDateStr(item.date) === normalizedTarget);

  if (dateRecords.length === 0) {
    return {
      isComplete: false,
      targetDate: normalizedTarget,
      totalMachines: BERANDA_MACHINES.length,
      filledMachines: 0,
      missingMachines: BERANDA_MACHINES.map(b => b.label),
      totalInput: 0,
      totalOutput: 0,
      avgRendemen: 0
    };
  }

  const missingMachines: string[] = [];
  let filledCount = 0;

  // Cek masing-masing dari 11 mesin rendemen pada Beranda Utama
  BERANDA_MACHINES.forEach(bm => {
    const entries = dateRecords.filter(r => bm.match(r.machine.trim()));
    const mOutput = entries.reduce((acc, curr) => acc + (curr.output || 0), 0);
    const mInput = entries.reduce((acc, curr) => acc + (curr.input || 0), 0);
    const hasData = mOutput > 0 || mInput > 0;

    if (hasData) {
      filledCount++;
    } else {
      missingMachines.push(bm.label);
    }
  });

  const isComplete = missingMachines.length === 0 && filledCount === BERANDA_MACHINES.length;

  // Total input, output, dan rendemen utama dihitung murni dari BS 1 s/d BS 8
  const { totalInput, totalOutput, avgRendemen } = calculateBS1To8Totals(dateRecords);

  return {
    isComplete,
    targetDate: normalizedTarget,
    totalMachines: BERANDA_MACHINES.length,
    filledMachines: filledCount,
    missingMachines,
    totalInput,
    totalOutput,
    avgRendemen
  };
}

/**
 * Cek apakah notifikasi untuk tanggal tertentu sudah pernah terkirim ke WhatsApp terdaftar.
 */
export function isDateNotificationAlreadySent(dateStr: string): boolean {
  if (!dateStr) return false;
  return safeGetItem(`rendemen_wa_sent_${dateStr}`) === "true";
}

/**
 * Menandai notifikasi untuk tanggal tertentu sudah terkirim agar tidak terkirim dua kali.
 */
export function markDateNotificationSent(dateStr: string): void {
  if (!dateStr) return;
  safeSetItem(`rendemen_wa_sent_${dateStr}`, "true");
}

// Client-side in-flight promise and cooldown tracker to ensure single-trigger dispatch
let inFlightSendPromise: Promise<any> | null = null;
let lastDispatchedSignature = "";
let lastDispatchedAt = 0;

/**
 * Mengirim notifikasi WA selesai rendemen ke nomor terdaftar.
 * Total Input yang dipakai adalah JUMLAH DARI BS 1 SAMPAI 8.
 * Format teks bold WhatsApp menggunakan tanda bintang tunggal (*).
 * Terkirim dengan SEKALI TRIGGER SEKALI (single-trigger guaranteed).
 */
export async function sendWhatsAppNotification(
  data: Calculation[], 
  targetDateStr?: string,
  force = false
) {
  if (!data || data.length === 0) return;

  const todayStr = getLocalTodayDateStr();
  let dateToNotify = normalizeDateStr(targetDateStr || todayStr);

  // Jika tanggal yang diminta tidak memiliki data, cari tanggal terbaru yang valid
  let dateRecords = data.filter(item => normalizeDateStr(item.date) === dateToNotify);
  if (dateRecords.length === 0) {
    const activeDates = Array.from(
      new Set(
        data
          .filter(i => (i.input || 0) > 0 || (i.output || 0) > 0)
          .map(i => normalizeDateStr(i.date))
          .filter(Boolean)
      )
    ).sort().reverse();
    if (activeDates.length > 0) {
      dateToNotify = activeDates[0];
      dateRecords = data.filter(item => normalizeDateStr(item.date) === dateToNotify);
    }
  }

  if (dateRecords.length === 0) return;

  // Kunci status tanggal segera terkirim agar proses lain (background sync) tidak memicu kiriman duplikat
  markDateNotificationSent(dateToNotify);

  // Total input, output, dan rendemen utama dihitung murni dari mesin BS 1 sampai BS 8
  const { bsRecords, totalInput, totalOutput, avgRendemen: rendemenUtama } = calculateBS1To8Totals(dateRecords);

  if (bsRecords.length === 0) {
    console.warn(`[WA NOTIF] Tidak ditemukan data BS 1-8 untuk tanggal ${dateToNotify}. Pengiriman dibatalkan agar tidak salah hitung.`);
    return;
  }

  console.log(
    `[WA NOTIF] Kalkulasi BS 1-8 (${bsRecords.length} unit) tgl ${dateToNotify}: ` +
    `Input=${totalInput.toFixed(2)} M³, Output=${totalOutput.toFixed(2)} M³, Rendemen=${rendemenUtama.toFixed(2)}%`
  );

  const formattedDate = formatIndoDate(dateToNotify, { day: "numeric", month: "long", year: "numeric" });

  let msg = "🚀 RENDEMENKU SUDAH SELESAI & LENGKAP 🚀\n";
  msg += `📅 Tanggal: ${formattedDate}\n`;
  msg += `⚙️ Status: Semua Mesin Beranda Sudah Terisi (11 Unit: BS 1-8, Poni A/B, Breakdown)\n`;
  msg += `📥 Total Input (BS 1-8): ${totalInput.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} M³\n`;
  msg += `📤 Total Output: ${totalOutput.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} M³\n`;
  msg += `📊 Rendemen Utama: ${rendemenUtama.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%\n\n`;
  msg += "* SILAHKAN CEK, REVIEW DAN ANALISA *\n";
  msg += "* Per KUWAT Sinergi Wujudkan Transformasi *\n";
  msg += "* RENDEMEN TINGGI BUKAN SEKEDAR ANGKA TAPI BUKTI DARI KERJA KERAS KITA DALAM MENGOPTIMALKAN SETIAP SERPIHAN KAYU *\n";
  msg += "BERSAMA KITA BISA";

  return sendCustomWhatsAppNotification(msg, force);
}

/**
 * Downtime notification dipertahankan untuk backward compatibility tetapi tidak dijalankan
 * otomatis sesuai instruksi mengabaikan downtime untuk notifikasi WA.
 */
export async function sendDowntimeNotification(data: DowntimeData[]) {
  if (data.length === 0) return;
  
  const todayDate = getLocalTodayDateStr();
  const todaysDowntime = data.filter(d => d.tanggal === todayDate);
  
  if (todaysDowntime.length === 0) return;

  let msg = "⚠️ UPDATE DOWNTIME MESIN ⚠️\n";
  msg += `📅 Tanggal: ${formatIndoDate(todayDate, { day: 'numeric', month: 'long', year: 'numeric' })}\n\n`;
  msg += `Ada ${todaysDowntime.length} catatan downtime hari ini.\n`;
  msg += "Segera periksa dan lakukan tindakan yang diperlukan untuk minimalisir waktu henti.\n\n";
  msg += typeof window !== "undefined" ? window.location.origin : "https://jaiz-qiusy.vercel.app";

  return sendCustomWhatsAppNotification(msg);
}

/**
 * Mengirim pesan WA sekali trigger ke server proxy /api/notify-wa.
 * Menghilangkan request langsung dari browser ke Fonnte yang menyebabkan CORS error
 * dan double trigger akibat fallback.
 */
export async function sendCustomWhatsAppNotification(message: string, force = false) {
  if (!message || !message.trim()) return;

  const signature = message.trim();
  const now = Date.now();

  // 1. Debounce pencegahan trigger berulang untuk pesan yang sama dalam 20 detik
  if (!force && lastDispatchedSignature === signature && (now - lastDispatchedAt < 20000)) {
    console.log("[WA NOTIF CLIENT] Trigger dibatalkan: pesan yang sama baru saja dikirim dalam 20 detik.");
    return { success: true, deduplicated: true, message: "Pesan sudah terkirim (cooldown)" };
  }

  // 2. Kunci in-flight: jika ada pengiriman yang sedang berjalan, gunakan Promise yang sama
  if (inFlightSendPromise && !force) {
    console.log("[WA NOTIF CLIENT] Menggunakan pengiriman aktif (in-flight dispatch lock)...");
    return inFlightSendPromise;
  }

  const dispatch = (async () => {
    try {
      lastDispatchedSignature = signature;
      lastDispatchedAt = Date.now();

      // Kirim satu kali melalui backend proxy Express (bebas CORS, single-flight ke Fonnte)
      const response = await axios.post("/api/notify-wa", {
        message: message,
        force: force
      });

      console.log("[WA NOTIF CLIENT] Berhasil terkirim via server proxy:", response.data);
      return response.data;
    } catch (err: any) {
      const errMsg = err?.response?.data?.error || err?.message || String(err);
      console.warn("[WA NOTIF CLIENT] Gagal mengirim pesan notifikasi WA:", errMsg);
      return { success: false, error: errMsg };
    } finally {
      inFlightSendPromise = null;
    }
  })();

  inFlightSendPromise = dispatch;
  return dispatch;
}
