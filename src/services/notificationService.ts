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

/**
 * Memeriksa apakah data rendemen untuk SEMUA MESIN pada BERANDA UTAMA (11 mesin)
 * sudah ada datanya (input > 0 atau output > 0) dari database Google Drive.
 * Mengabaikan seluruh data lain (order, realtime, performa, downtime, ganti gergaji).
 */
export function checkRendemenComplete(
  data: Calculation[], 
  targetDate: string
): RendemenCompletionStatus {
  const dateRecords = data.filter(item => {
    const itemDate = item.date.includes("T") ? item.date.split("T")[0] : item.date;
    return itemDate === targetDate;
  });

  if (dateRecords.length === 0) {
    return {
      isComplete: false,
      targetDate,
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

  const totalInput = dateRecords.reduce((acc, curr) => acc + (curr.input || 0), 0);
  const totalOutput = dateRecords.reduce((acc, curr) => acc + (curr.output || 0), 0);
  const avgRendemen = totalInput > 0 ? (totalOutput / totalInput) * 100 : 0;

  return {
    isComplete,
    targetDate,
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

/**
 * Mengirim notifikasi WA selesai rendemen ke nomor terdaftar.
 * Pesan merangkum kelengkapan semua 11 mesin beranda utama, total input/output, dan rendemen.
 */
export async function sendWhatsAppNotification(data: Calculation[], targetDateStr?: string) {
  if (!data || data.length === 0) return;

  const todayStr = getLocalTodayDateStr();
  let dateToNotify = targetDateStr || todayStr;

  // Jika tanggal yang diminta tidak memiliki data, cari tanggal terbaru yang valid
  let dateRecords = data.filter(item => item.date === dateToNotify);
  if (dateRecords.length === 0) {
    const activeDates = Array.from(new Set(data.filter(i => i.input > 0 || i.output > 0).map(i => i.date))).sort().reverse();
    if (activeDates.length > 0) {
      dateToNotify = activeDates[0];
      dateRecords = data.filter(item => item.date === dateToNotify);
    }
  }

  if (dateRecords.length === 0) return;

  const totalInput = dateRecords.reduce((acc, curr) => acc + (curr.input || 0), 0);
  const totalOutput = dateRecords.reduce((acc, curr) => acc + (curr.output || 0), 0);
  const totalUtama = dateRecords.reduce((acc, curr) => acc + (curr.utama || 0), 0);
  const rendemenUtama = totalInput > 0 ? (totalUtama / totalInput) * 100 : (totalInput > 0 ? (totalOutput / totalInput) * 100 : 0);

  const formattedDate = formatIndoDate(dateToNotify, { day: "numeric", month: "long", year: "numeric" });
  const appUrl = typeof window !== "undefined" ? window.location.origin : "https://jaiz-qiusy.vercel.app";

  let msg = "🚀 RENDEMENKU SUDAH SELESAI & LENGKAP 🚀\n";
  msg += `📅 Tanggal: ${formattedDate}\n`;
  msg += `⚙️ Status: Semua Mesin Beranda Sudah Terisi (11 Unit: BS 1-8, Poni A/B, Breakdown)\n`;
  msg += `📥 Total Input: ${totalInput.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} M³\n`;
  msg += `📤 Total Output: ${totalOutput.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} M³\n`;
  msg += `📊 Rendemen Utama: ${rendemenUtama.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%\n\n`;
  msg += "** SILAHKAN CEK, REVIEW DAN ANALISA **\n";
  msg += "** Per KUWAT Sinergi Wujudkan Transformasi **\n";
  msg += "** RENDEMEN TINGGI BUKAN SEKEDAR ANGKA TAPI BUKTI DARI KERJA KERAS KITA DALAM MENGOPTIMALKAN SETIAP SERPIHAN KAYU **\n";
  msg += "BERSAMA KITA BISA\n\n";
  msg += appUrl;

  return sendCustomWhatsAppNotification(msg);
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

export async function sendCustomWhatsAppNotification(message: string) {
  const FONNTE_TOKEN = "ZMmGJ6dN3ZB8qCNKUMMn";
  const DEFAULT_TARGET = "6285725766343,6282165053509,62895323091432,6281276267423";

  try {
    const response = await axios.post(
      "https://api.fonnte.com/send",
      { target: DEFAULT_TARGET, message: message, delay: "2", countryCode: "62" },
      { headers: { Authorization: FONNTE_TOKEN } }
    );
    console.log("Direct Custom WA request:", response.data);
    if (response.data && response.data.status === false) {
       console.warn("Fonnte Direct API Issue:", response.data.reason);
       throw new Error(response.data.reason || "Fonnte API returned status false");
    }
    return response.data;
  } catch (error) {
    console.info("Direct custom call failed, trying fallback...", error);
    try {
      const response = await axios.post("/api/notify-wa", {
        message: message
      });
      console.log("Fallback Custom WA Notification response:", response.data);
      if (response.data && response.data.data && response.data.data.status === false) {
         console.warn("Fonnte Fallback API Issue:", response.data.data.reason);
         return { status: false, reason: response.data.data.reason };
      }
      return response.data;
    } catch (fallbackError: any) {
      const errorMessage = fallbackError?.response?.data?.reason || fallbackError?.message || String(fallbackError);
      console.warn("Failed to send Custom WA notification:", errorMessage);
      return { status: false, reason: errorMessage };
    }
  }
}
