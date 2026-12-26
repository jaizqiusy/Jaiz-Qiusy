import React, { useState, useMemo, useEffect } from "react";
import { GergajiItemData } from "../services/sheetService";
import { 
  Disc, 
  ChevronDown, 
  X, 
  Calendar
} from "lucide-react";
import { cn } from "../lib/utils";
import { getLocalTodayDateStr, formatIndoDate } from "../lib/dateUtils";

interface GergajiBottomBarProps {
  data: GergajiItemData[];
  selectedDate: string; // YYYY-MM-DD
  autoFollowToday?: boolean;
  isVisible?: boolean;
  bottomClass?: string; // Positioning class, e.g. "bottom-[3.8rem]" or "bottom-[7.4rem]"
  isMinimized?: boolean;
  onToggleMinimize?: (minimized: boolean) => void;
  minimizedPosition?: "left" | "right";
}

// Urutan standar 11 mesin gergaji: BS 1 s/d BS 8, PONI A, PONI B, BREAKDOWN
const STANDARD_MACHINES = [
  "BS 1",
  "BS 2",
  "BS 3",
  "BS 4",
  "BS 5",
  "BS 6",
  "BS 7",
  "BS 8",
  "PONI A",
  "PONI B",
  "BREAKDOWN"
];

function normalizeMachineKey(raw: string): string {
  if (!raw) return "";
  const cleaned = raw.toUpperCase().replace(/\s+/g, " ").trim();
  const bsMatch = cleaned.replace(/\s+/g, "").match(/^BS\.?([1-8])$/);
  if (bsMatch) return `BS ${bsMatch[1]}`;
  if (cleaned === "PONIA" || cleaned === "PONI A") return "PONI A";
  if (cleaned === "PONIB" || cleaned === "PONI B") return "PONI B";
  if (cleaned === "BREAKDOWN" || cleaned === "BREAK DOWN") return "BREAKDOWN";
  return cleaned;
}

export default function GergajiBottomBar({
  data,
  selectedDate,
  autoFollowToday = true,
  isVisible = true,
  bottomClass = "bottom-[3.8rem]",
  isMinimized: controlledMinimized,
  onToggleMinimize,
  minimizedPosition = "left"
}: GergajiBottomBarProps) {
  const [internalMinimized, setInternalMinimized] = useState(false);
  const [activeDate, setActiveDate] = useState<string>(selectedDate);
  const [manualPillDate, setManualPillDate] = useState<string | null>(null);

  const isMinimized = controlledMinimized !== undefined ? controlledMinimized : internalMinimized;
  const setMinimized = (val: boolean) => {
    if (onToggleMinimize) {
      onToggleMinimize(val);
    } else {
      setInternalMinimized(val);
    }
  };

  // Find latest active date with blade changes in dataset
  const latestActiveDate = useMemo(() => {
    if (!data || data.length === 0) return selectedDate;
    const dateSums: Record<string, number> = {};
    data.forEach(item => {
      if (item.totalGantiHarian > 0 && item.tanggal) {
        dateSums[item.tanggal] = (dateSums[item.tanggal] || 0) + item.totalGantiHarian;
      }
    });
    const sortedActiveDates = Object.keys(dateSums).sort().reverse();
    return sortedActiveDates.length > 0 ? sortedActiveDates[0] : selectedDate;
  }, [data, selectedDate]);

  // Reset manual pill override when parent selectedDate or autoFollowToday changes
  useEffect(() => {
    setManualPillDate(null);
  }, [selectedDate, autoFollowToday]);

  // Synchronize active date with today / selectedDate / latest active fallback
  useEffect(() => {
    if (manualPillDate) {
      setActiveDate(manualPillDate);
      return;
    }

    if (autoFollowToday) {
      const realToday = getLocalTodayDateStr();
      const hasDataOnToday = data.some(d => d.tanggal === realToday && d.totalGantiHarian > 0);
      if (hasDataOnToday) {
        setActiveDate(realToday);
        return;
      }
    }

    const hasDataOnSelected = data.some(d => d.tanggal === selectedDate && d.totalGantiHarian > 0);
    if (hasDataOnSelected) {
      setActiveDate(selectedDate);
    } else if (!autoFollowToday && data.some(d => d.tanggal === selectedDate)) {
      setActiveDate(selectedDate);
    } else if (latestActiveDate) {
      setActiveDate(latestActiveDate);
    } else {
      setActiveDate(selectedDate);
    }
  }, [selectedDate, latestActiveDate, data, autoFollowToday, manualPillDate]);

  // Available unique dates in dataset sorted
  const availableDates = useMemo(() => {
    const dates = Array.from(new Set(data.map(d => d.tanggal).filter(Boolean))).sort();
    return dates;
  }, [data]);

  // Items for the active view date
  const dayItems = useMemo(() => {
    if (!data || data.length === 0) return [];
    return data.filter(d => d.tanggal === activeDate);
  }, [data, activeDate]);

  // Structured machine list guaranteed in order from BS 1 through BREAKDOWN
  const machineList = useMemo(() => {
    const itemMap = new Map<string, GergajiItemData>();
    dayItems.forEach(item => {
      const key = normalizeMachineKey(item.mesin);
      itemMap.set(key, item);
    });

    const result: { machine: string; data?: GergajiItemData; order: number }[] = [];

    // 1. Fixed sequence for standard 11 machines: BS 1 to BREAKDOWN
    STANDARD_MACHINES.forEach((m, idx) => {
      const key = normalizeMachineKey(m);
      const found = itemMap.get(key);
      result.push({
        machine: m,
        data: found,
        order: idx + 1
      });
      itemMap.delete(key);
    });

    // 2. If any extra machines exist in sheet for that date, append them
    let nextOrder = STANDARD_MACHINES.length + 1;
    itemMap.forEach((item, key) => {
      result.push({
        machine: item.mesin || key,
        data: item,
        order: nextOrder++
      });
    });

    return result;
  }, [dayItems]);

  // Summary statistics for active day
  const summary = useMemo(() => {
    let grandTotal = 0;
    let activeMachinesCount = 0;

    dayItems.forEach(item => {
      grandTotal += item.totalGantiHarian;
      if (item.totalGantiHarian > 0) {
        activeMachinesCount++;
      }
    });

    return {
      grandTotal,
      activeMachinesCount
    };
  }, [dayItems]);

  // Formatted date string (e.g. 18 Des 2026)
  const formattedDate = useMemo(() => {
    if (!activeDate) return "-";
    return formatIndoDate(activeDate, { day: "numeric", month: "short", year: "numeric" });
  }, [activeDate]);

  if (!isVisible || data.length === 0) return null;

  // Minimized state: Balon Mengambang dengan Simbol Gergaji
  if (isMinimized) {
    return (
      <div className={cn(
        "fixed z-30 pointer-events-auto transition-all duration-300", 
        bottomClass,
        minimizedPosition === "left" ? "left-3" : "right-3"
      )}>
        <div className="flex flex-col items-start select-none group">
          {/* Balon Kata / Speech Bubble Callout */}
          <div 
            onClick={() => setMinimized(false)}
            className="relative mb-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 text-slate-950 font-black text-[9px] uppercase tracking-wider shadow-[0_4px_12px_rgba(245,158,11,0.4)] flex items-center gap-1.5 animate-bounce ring-1 ring-amber-300/70 cursor-pointer hover:scale-105 transition-transform"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-slate-950 animate-ping inline-block" />
            <span>Ganti Gergaji</span>
            <span className="bg-slate-950 text-amber-300 px-1 py-0.2 rounded font-mono text-[9px] font-black">
              {summary.grandTotal}x
            </span>
            {/* Balloon triangle tail */}
            <div className="absolute -bottom-1 left-4 w-2 h-2 bg-amber-500 rotate-45" />
          </div>

          {/* Balon Bulat dengan Simbol Gergaji */}
          <button
            onClick={() => setMinimized(false)}
            className="w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-gradient-to-br from-[#1E1B4B] via-[#0F172A] to-[#1E293B] border-2 border-amber-400 shadow-[0_8px_25px_rgba(245,158,11,0.45)] ring-4 ring-amber-400/25 flex items-center justify-center relative hover:scale-110 active:scale-95 transition-all cursor-pointer"
            title={`Ganti Gergaji: ${summary.grandTotal}x (${formattedDate}) - Klik untuk buka rincian`}
          >
            <div className="relative flex items-center justify-center">
              <Disc 
                size={24} 
                className="text-amber-400 animate-[spin_10s_linear_infinite] group-hover:rotate-180 transition-transform duration-700" 
              />
            </div>
            
            {/* Counter badge on top right */}
            <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white font-mono font-black text-[10px] flex items-center justify-center border-2 border-slate-900 shadow-md">
              {summary.grandTotal}x
            </span>

            {/* Live pulsing dot on bottom right */}
            <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-amber-400 border-2 border-[#0F172A] animate-ping" />
            <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-amber-400 border-2 border-[#0F172A]" />
          </button>
        </div>
      </div>
    );
  }

  // Expanded View: Tampilan Rincian Ganti Gergaji Sederhana & Jelas
  return (
    <>
      {/* Backdrop overlay */}
      <div 
        onClick={() => setMinimized(true)}
        className="fixed inset-0 bg-black/60 backdrop-blur-[3px] z-40 transition-opacity animate-in fade-in duration-200"
      />

      <div className={cn(
        "fixed inset-x-2 sm:inset-x-4 max-w-lg mx-auto z-50 pointer-events-auto transition-all duration-300", 
        bottomClass
      )}>
        <div className="bg-[#0B132B]/98 text-white backdrop-blur-xl border border-amber-400/40 rounded-2xl sm:rounded-3xl shadow-[0_20px_60px_rgba(0,0,0,0.6)] p-3 sm:p-4 overflow-hidden ring-1 ring-amber-400/25 max-h-[82vh] flex flex-col">
          
          {/* 1. JUDUL & INFORMASI RINGKAS */}
          <div className="flex items-center justify-between gap-2.5 pb-2.5 border-b border-slate-700/80 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center shrink-0 shadow-inner">
                <Disc size={22} className="text-amber-400 animate-[spin_12s_linear_infinite]" />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse inline-block" />
                    Rincian Ganti Gergaji
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/40 text-amber-200 font-bold font-mono">
                    {formattedDate}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-base sm:text-lg font-black font-mono text-white tracking-tight">
                    {summary.grandTotal} <span className="text-xs text-amber-300 font-bold">Total Kali</span>
                  </span>
                  <span className="text-[11px] text-slate-300">
                    • {summary.activeMachinesCount} Mesin Ganti
                  </span>
                </div>
              </div>
            </div>

            {/* Tombol Tutup */}
            <button
              onClick={() => setMinimized(true)}
              className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1 shadow-md transition-all active:scale-95 cursor-pointer shrink-0"
              title="Tutup rincian gergaji"
            >
              <span>Tutup</span>
              <X size={15} />
            </button>
          </div>

          {/* 2. FILTER TANGGAL */}
          <div className="py-2 border-b border-slate-700/60 shrink-0">
            <div className="flex items-center justify-between mb-1.5 px-0.5">
              <div className="flex items-center gap-1.5">
                <Calendar size={13} className="text-amber-400 shrink-0" />
                <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                  Filter Tanggal
                </span>
              </div>
              <span className="text-[10px] text-amber-300/80 font-mono">
                {availableDates.length} Hari Tersedia
              </span>
            </div>

            {/* Scrollable Date Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto py-1 no-scrollbar">
              {availableDates.map(d => {
                const dayNum = d.split("-")[2] ? parseInt(d.split("-")[2], 10) : d;
                const isCur = d === activeDate;
                return (
                  <button
                    key={"date-pill-" + d}
                    onClick={() => {
                      setManualPillDate(d);
                      setActiveDate(d);
                    }}
                    className={cn(
                      "min-w-[32px] h-8 px-2 rounded-lg text-xs font-mono font-bold transition-all shrink-0 flex items-center justify-center cursor-pointer",
                      isCur 
                        ? "bg-amber-400 text-slate-950 shadow-md font-black scale-105 ring-2 ring-amber-300/60" 
                        : "bg-slate-800/90 hover:bg-slate-700 text-slate-300 border border-slate-700/70"
                    )}
                    title={`Pilih tanggal ${d}`}
                  >
                    {dayNum}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. RINCIAN GANTI GERGAJI DARI BS 1 SAMPAI BREAKDOWN */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-2 py-2 pr-1 mt-1">
            {machineList.map((item) => {
              const totalChanges = item.data?.totalGantiHarian || 0;
              const hasChanges = totalChanges > 0;
              const keteranganText = item.data?.keterangan && item.data.keterangan !== "-" 
                ? item.data.keterangan 
                : "Normal (Tidak ada pergantian)";

              return (
                <div 
                  key={"gergaji-row-" + item.machine}
                  className={cn(
                    "rounded-xl sm:rounded-2xl p-2.5 sm:p-3 border transition-all flex flex-col gap-1.5",
                    hasChanges
                      ? "bg-slate-800/95 hover:bg-slate-800 border-amber-400/40 shadow-sm"
                      : "bg-slate-900/50 hover:bg-slate-900/70 border-slate-800/70 opacity-70"
                  )}
                >
                  {/* Baris Mesin & Jml Ganti */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={cn(
                        "w-7 h-7 rounded-lg font-mono font-black text-xs flex items-center justify-center shrink-0 border",
                        hasChanges
                          ? "bg-amber-400/20 text-amber-300 border-amber-400/50 shadow-inner"
                          : "bg-slate-800 text-slate-400 border-slate-700"
                      )}>
                        {item.order}
                      </span>
                      <span className="text-sm sm:text-base font-black text-white tracking-wide truncate">
                        {item.machine}
                      </span>
                    </div>

                    <div>
                      {hasChanges ? (
                        <span className="px-2.5 sm:px-3 py-1 rounded-full bg-amber-400 text-slate-950 font-black text-xs shadow-xs inline-flex items-center gap-1 font-mono">
                          <span>{totalChanges}</span>
                          <span>Kali Ganti</span>
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-400 font-semibold text-[11px] border border-slate-700/60">
                          0 Kali Ganti
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Keterangan */}
                  <div className="pt-1 border-t border-slate-700/40 flex items-start gap-1.5 text-xs">
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider shrink-0 pt-0.5">
                      Keterangan:
                    </span>
                    <div className="flex-1 min-w-0">
                      {hasChanges ? (
                        <span className="font-bold text-amber-200 bg-amber-400/10 border border-amber-400/25 px-2 py-0.5 rounded-md inline-block leading-relaxed">
                          {keteranganText}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">
                          {keteranganText}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 4. FOOTER SIMPLE */}
          <div className="pt-2 border-t border-slate-700/60 flex items-center justify-between text-xs text-slate-400 px-1 shrink-0">
            <span className="text-[11px] text-slate-400 font-mono">
              BS 1 s/d BREAKDOWN ({machineList.length} Mesin)
            </span>
            <button
              onClick={() => setMinimized(true)}
              className="text-amber-400 hover:text-amber-300 font-bold text-xs flex items-center gap-1 py-1 px-2.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <span>Tutup Rincian</span>
              <ChevronDown size={14} />
            </button>
          </div>

        </div>
      </div>
    </>
  );
}
