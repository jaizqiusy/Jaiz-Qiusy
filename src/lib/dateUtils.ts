/**
 * Timezone-safe local date utilities.
 * Prevents UTC-to-local off-by-one day bugs when using YYYY-MM-DD strings.
 */

const MONTH_MAP: Record<string, string> = {
  jan: "01", januari: "01", january: "01",
  feb: "02", februari: "02", february: "02",
  mar: "03", maret: "03", march: "03",
  apr: "04", april: "04",
  mei: "05", may: "05",
  jun: "06", juni: "06", june: "06",
  jul: "07", juli: "07", july: "07",
  agu: "08", aug: "08", agustus: "08", august: "08",
  sep: "09", sept: "09", september: "09",
  okt: "10", oct: "10", oktober: "10", october: "10",
  nov: "11", november: "11",
  des: "12", dec: "12", desember: "12", december: "12"
};

/**
 * Returns today's local date in YYYY-MM-DD format (never shifted by UTC).
 */
export function getLocalTodayDateStr(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD (or ISO) string as a local Date object at 00:00:00 local time,
 * avoiding JS's default UTC-midnight parsing for YYYY-MM-DD.
 */
export function parseLocalYMD(dateStr: string): Date {
  if (!dateStr) return new Date();
  const ymd = dateStr.includes("T") ? dateStr.split("T")[0] : dateStr.trim();
  const match = ymd.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) {
    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10) - 1;
    const day = parseInt(match[3], 10);
    return new Date(year, month, day);
  }
  const fallback = new Date(dateStr);
  return isNaN(fallback.getTime()) ? new Date() : fallback;
}

/**
 * Formats a YYYY-MM-DD (or ISO) date string safely using Indonesian locale.
 */
export function formatIndoDate(
  dateStr: string,
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }
): string {
  if (!dateStr) return "-";
  return parseLocalYMD(dateStr).toLocaleDateString("id-ID", options);
}

/**
 * Normalizes various spreadsheet date formats (Excel serial number, YYYY-MM-DD,
 * D-MMM-YYYY, DD/MM/YYYY, etc.) into YYYY-MM-DD without timezone shifts.
 */
export function normalizeDateToYMD(rawDate: any): string {
  if (rawDate === null || rawDate === undefined || rawDate === "") return "";

  if (typeof rawDate === "number") {
    // Excel serial dates are UTC day counts since 1899-12-30
    const dateObj = new Date(Math.round((rawDate - 25569) * 86400 * 1000));
    if (!isNaN(dateObj.getTime())) {
      const y = dateObj.getUTCFullYear();
      const m = String(dateObj.getUTCMonth() + 1).padStart(2, "0");
      const d = String(dateObj.getUTCDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
    return "";
  }

  const s = String(rawDate).trim();
  if (!s) return "";

  // 1. YYYY-MM-DD or YYYY/MM/DD (with optional time)
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, "0");
    const d = isoMatch[3].padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  // 2. D-MMM-YYYY or D MMM YY (e.g. 16-Dec-2026, 1 Dec 26)
  const textMonthMatch = s.match(/^(\d{1,2})[\s/-]+([A-Za-z]+)[\s/-]+(\d{2,4})$/);
  if (textMonthMatch) {
    const d = textMonthMatch[1].padStart(2, "0");
    const monStr = textMonthMatch[2].toLowerCase();
    const m = MONTH_MAP[monStr];
    let y = textMonthMatch[3];
    if (y.length === 2) y = `20${y}`;
    if (m) return `${y}-${m}-${d}`;
  }

  // 3. DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (dmyMatch) {
    const first = parseInt(dmyMatch[1], 10);
    const second = parseInt(dmyMatch[2], 10);
    const y = dmyMatch[3];
    // Assume DD/MM/YYYY unless second > 12 (MM/DD/YYYY)
    if (second > 12) {
      return `${y}-${String(first).padStart(2, "0")}-${String(second).padStart(2, "0")}`;
    }
    return `${y}-${String(second).padStart(2, "0")}-${String(first).padStart(2, "0")}`;
  }

  // 4. Generic Date fallback using local calendar components
  try {
    const parsed = new Date(s);
    if (!isNaN(parsed.getTime())) {
      return getLocalTodayDateStr(parsed);
    }
  } catch (_) {}

  return s;
}
