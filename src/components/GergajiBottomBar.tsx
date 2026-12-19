import React, { useState, useMemo, useEffect } from "react";
import { GergajiItemData } from "../services/sheetService";
import { 
  Disc, 
  ChevronDown, 
  X, 
  Calendar, 
  Wrench,
  Search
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
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeDate, setActiveDate] = useState<string>(selectedDate);
  const [manualPillDate, setManualPillDate] = useState<string | null>(null);
  const [machineSearch, setMachineSearch] = useState("");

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

  // Filter items for the active view date
  const dayItems = useMemo(() => {
    if (!data || data.length === 0) return [];
    const items = data.filter(d => d.tanggal === activeDate);
    // Sort standard order: BS 1 to BS 8, PONI A, PONI B, BREAKDOWN
    const orderPriority: Record<string, number> = {
      "BS 1": 1, "BS 2": 2, "BS 3": 3, "BS 4": 4,
      "BS 5": 5, "BS 6": 6, "BS 7": 7, "BS 8": 8,
      "PONI A": 9, "PONI B": 10, "BREAKDOWN": 11
    };
    return [...items].sort((a, b) => {
      const pA = orderPriority[a.mesin] || 99;
      const pB = orderPriority[b.mesin] || 99;
      return pA - pB;
    });
  }, [data, activeDate]);

  // Summary statistics for active day
  const summary = useMemo(() => {
    let grandTotal = 0;
    let activeMachinesCount = 0;
    let topMachine: GergajiItemData | null = null;
    const reasonTotals = {
      tumpul: 0,
      pecah: 0,
      nebal: 0,
      nipis: 0,
      kasar: 0,
      putus: 0,
      kenaBatu: 0,
      kenaPaku: 0
    };

    dayItems.forEach(item => {
      grandTotal += item.totalGantiHarian;
      if (item.totalGantiHarian > 0) {
        activeMachinesCount++;
        if (!topMachine || item.totalGantiHarian > topMachine.totalGantiHarian) {
          topMachine = item;
        }
      }
      if (item.reasons) {
        reasonTotals.tumpul += item.reasons.tumpul || 0;
        reasonTotals.pecah += item.reasons.pecah || 0;
        reasonTotals.nebal += item.reasons.nebal || 0;
        reasonTotals.nipis += item.reasons.nipis || 0;
        reasonTotals.kasar += item.reasons.kasar || 0;
        reasonTotals.putus += item.reasons.putus || 0;
        reasonTotals.kenaBatu += item.reasons.kenaBatu || 0;
        reasonTotals.kenaPaku += item.reasons.kenaPaku || 0;
      }
    });

    return {
      grandTotal,
      activeMachinesCount,
      totalMachines: dayItems.length,
      topMachine,
      reasonTotals
    };
  }, [dayItems]);

  // Machines with changes > 0 for ticker
  const activeChangeItems = useMemo(() => {
    return dayItems.filter(item => item.totalGantiHarian > 0);
  }, [dayItems]);

  // Formatted date string (e.g. 18 Des 2026)
  const formattedDate = useMemo(() => {
    if (!activeDate) return "-";
    return formatIndoDate(activeDate, { day: "numeric", month: "short", year: "numeric" });
  }, [activeDate]);

  // Filtered items in drawer by search term
  const filteredDrawerItems = useMemo(() => {
    if (!machineSearch.trim()) return dayItems;
    const term = machineSearch.toLowerCase();
    return dayItems.filter(item => 
      item.mesin.toLowerCase().includes(term) ||
      item.keterangan.toLowerCase().includes(term)
    );
  }, [dayItems, machineSearch]);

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

  // Expanded View: Elegant Drawer Overlay
  return (
    <>
      {/* Backdrop overlay */}
      <div 
        onClick={() => setMinimized(true)}
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px] z-40 transition-opacity animate-in fade-in duration-200"
      />

      <div className={cn(
        "fixed inset-x-2 sm:inset-x-4 max-w-xl mx-auto z-50 pointer-events-auto transition-all duration-300", 
        bottomClass
      )}>
        <div className="bg-[#0B132B]/98 text-white backdrop-blur-xl border border-amber-400/30 rounded-2xl sm:rounded-3xl shadow-2xl p-3 sm:p-4 overflow-hidden ring-1 ring-amber-400/20 max-h-[80vh] flex flex-col">
          
          {/* Main Header Row */}
          <div className="flex items-center justify-between gap-2.5 pb-2.5 border-b border-slate-700/80 shrink-0">
            {/* Left: Title & Quick Overview */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center shrink-0 shadow-inner">
                <Disc size={20} className="text-amber-400 animate-[spin_12s_linear_infinite]" />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="flex items-center gap-1 text-xs font-black uppercase tracking-wider text-amber-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse inline-block" />
                    Rincian Ganti Gergaji
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/40 text-amber-200 font-bold">
                    {formattedDate}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-lg font-black font-mono text-white tracking-tight">
                    {summary.grandTotal} <span className="text-xs text-amber-300 font-bold">Total Kali</span>
                  </span>
                  <span className="text-[11px] text-slate-300">
                    • {summary.activeMachinesCount} Mesin Ganti
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Quick date switch button if viewing another date */}
              {activeDate !== selectedDate && (
                <button
                  onClick={() => {
                    setManualPillDate(null);
                    setActiveDate(selectedDate);
                  }}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-bold text-amber-300 transition-all flex items-center gap-1 hidden xs:flex"
                  title="Sesuaikan dengan tanggal terpilih di Beranda"
                >
                  <Calendar size={11} />
                  <span>Ikuti Filter</span>
                </button>
              )}

              {/* Tutup & Kembalikan ke Balon */}
              <button
                onClick={() => setMinimized(true)}
                className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1 shadow-md transition-all active:scale-95"
                title="Tutup dan kembalikan ke balon"
              >
                <span>Tutup</span>
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Drawer Content Body */}
          <div className="mt-2.5 space-y-2.5 flex-1 min-h-0 flex flex-col overflow-hidden">
            
            {/* Header & Date Selector */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 border-b border-slate-700/60 shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-amber-400 uppercase tracking-wide flex items-center gap-1.5">
                  <Wrench size={13} />
                  <span>Sawmill 2026 (Sheet Gergaji Desember)</span>
                </span>
              </div>

              {/* Scrollable Date Pills */}
              <div className="flex items-center gap-1 overflow-x-auto py-0.5 no-scrollbar">
                <span className="text-xs text-slate-400 font-bold shrink-0 flex items-center gap-1 mr-1">
                  <Calendar size={12} className="text-amber-400" />
                  <span>Tgl:</span>
                </span>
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
                        "min-w-[28px] h-7 px-2 rounded-lg text-xs font-mono font-bold transition-all shrink-0 flex items-center justify-center",
                        isCur 
                          ? "bg-amber-400 text-slate-950 shadow-md font-black scale-105" 
                          : "bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/60"
                      )}
                      title={`Pilih tanggal ${d}`}
                    >
                      {dayNum}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Compact KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-center shrink-0">
              <div className="bg-slate-800/90 rounded-xl p-2 border border-slate-700/70 shadow-xs">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Total Pergantian</div>
                <div className="text-base sm:text-lg font-black text-amber-400 mt-0.5 font-mono">
                  {summary.grandTotal} <span className="text-[10px] font-normal text-slate-400">Kali</span>
                </div>
              </div>
              <div className="bg-slate-800/90 rounded-xl p-2 border border-slate-700/70 shadow-xs">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Mesin Aktif Ganti</div>
                <div className="text-base sm:text-lg font-black text-white mt-0.5 font-mono">
                  {summary.activeMachinesCount} <span className="text-[10px] font-normal text-slate-400">dari {summary.totalMachines}</span>
                </div>
              </div>
              <div className="bg-slate-800/90 rounded-xl p-2 border border-slate-700/70 shadow-xs">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Mesin Terbanyak</div>
                <div className="text-xs sm:text-sm font-black text-amber-300 mt-1 truncate">
                  {summary.topMachine && summary.topMachine.totalGantiHarian > 0 
                    ? `${summary.topMachine.mesin} (${summary.topMachine.totalGantiHarian}x)` 
                    : "-"}
                </div>
              </div>
              <div className="bg-slate-800/90 rounded-xl p-2 border border-slate-700/70 shadow-xs">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Alasan Dominan</div>
                <div className="text-xs sm:text-sm font-bold text-cyan-300 mt-1 truncate">
                  {summary.reasonTotals.tumpul > 0 || summary.reasonTotals.pecah > 0 
                    ? `Tumpul: ${summary.reasonTotals.tumpul}x • Pecah: ${summary.reasonTotals.pecah}x` 
                    : "Semua Normal"}
                </div>
              </div>
            </div>

            {/* Filter Search Input */}
            <div className="relative shrink-0">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={machineSearch}
                onChange={(e) => setMachineSearch(e.target.value)}
                placeholder="Cari mesin atau keterangan (contoh: BS 1, tumpul, pecah)..."
                className="w-full bg-slate-850/90 border border-slate-700/80 rounded-xl pl-9 pr-8 py-2 text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
              />
              {machineSearch && (
                <button 
                  onClick={() => setMachineSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Machine Cards List */}
            <div className="overflow-y-auto space-y-2 pr-1 flex-1 min-h-[140px] max-h-[38vh] sm:max-h-[44vh]">
              {filteredDrawerItems.length > 0 ? (
                filteredDrawerItems.map((item, idx) => {
                  const hasChanges = item.totalGantiHarian > 0;
                  const orderNum = idx + 1;
                  return (
                    <div 
                      key={"gergaji-row-" + item.mesin}
                      className={cn(
                        "rounded-2xl p-3 border transition-all flex flex-col gap-2",
                        hasChanges
                          ? "bg-slate-800/95 hover:bg-slate-800 border-slate-700 shadow-sm"
                          : "bg-slate-900/50 hover:bg-slate-900/70 border-slate-800/60 opacity-60"
                      )}
                    >
                      {/* Top Row: Machine Number, Machine Name, Change Count Badge */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className={cn(
                            "w-7 h-7 rounded-xl font-black text-xs flex items-center justify-center shrink-0 border",
                            hasChanges
                              ? "bg-amber-400/20 text-amber-300 border-amber-400/40"
                              : "bg-slate-800 text-slate-400 border-slate-700"
                          )}>
                            {orderNum}
                          </span>
                          <span className="text-base font-black text-white tracking-tight">
                            {item.mesin}
                          </span>
                        </div>

                        {hasChanges ? (
                          <span className="px-3 py-1 rounded-full bg-amber-400 text-slate-950 font-black text-xs shadow-xs">
                            {item.totalGantiHarian} Kali Ganti
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-400 font-bold text-[11px] border border-slate-700/60">
                            Normal (0x)
                          </span>
                        )}
                      </div>

                      {/* Bottom Row: Clear, Legible Keterangan */}
                      <div className="pt-1.5 border-t border-slate-700/40 flex items-start gap-1.5">
                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wide shrink-0 pt-0.5">
                          Keterangan:
                        </span>
                        <div className="flex-1 min-w-0">
                          {item.keterangan && item.keterangan !== "-" ? (
                            <span className="text-xs sm:text-[13px] font-bold text-amber-200 bg-amber-400/10 border border-amber-400/25 px-2.5 py-1 rounded-lg inline-block leading-relaxed">
                              {item.keterangan}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400 italic">
                              Normal • Tidak ada pergantian gergaji
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-6 text-slate-400 text-xs">
                  Tidak ada data mesin gergaji yang cocok dengan pencarian "{machineSearch}".
                </div>
              )}
            </div>

            {/* Bottom Footer Action */}
            <div className="pt-2 flex items-center justify-between text-xs text-slate-400 border-t border-slate-700/60 px-1 shrink-0">
              <span className="text-[11px] text-slate-400">Sheet: Gergaji Desember</span>
              <button
                onClick={() => setMinimized(true)}
                className="text-amber-400 hover:text-amber-300 font-bold text-xs flex items-center gap-1 py-0.5 px-2 rounded-lg hover:bg-slate-800 transition-colors"
              >
                <span>Tutup Rincian</span>
                <ChevronDown size={14} />
              </button>
            </div>

          </div>

        </div>
      </div>
    </>
  );
}
