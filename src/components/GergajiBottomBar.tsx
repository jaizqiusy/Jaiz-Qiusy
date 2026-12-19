import React, { useState, useMemo, useEffect } from "react";
import { GergajiItemData } from "../services/sheetService";
import { 
  Disc, 
  ChevronUp, 
  ChevronDown, 
  X, 
  Layers, 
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

  // Minimized state: sleek floating pill button
  if (isMinimized) {
    return (
      <div className={cn(
        "absolute z-30 pointer-events-auto transition-all duration-300", 
        bottomClass,
        minimizedPosition === "left" ? "left-2.5" : "right-2.5"
      )}>
        <button
          onClick={() => setMinimized(false)}
          className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0B132B]/95 text-white border border-amber-400/40 shadow-xl backdrop-blur-md text-xs font-bold hover:bg-[#152244] transition-all hover:scale-105 active:scale-95 group"
          title="Tampilkan Bar Ganti Gergaji"
        >
          <div className="relative flex items-center justify-center">
            <Disc size={15} className="text-amber-400 group-hover:rotate-90 transition-transform duration-500" />
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping absolute -top-0.5 -right-0.5" />
          </div>
          <span className="text-[11px] font-black uppercase tracking-wider text-amber-300">Ganti Gergaji:</span>
          <span className="text-amber-400 font-mono font-black text-xs">{summary.grandTotal}x</span>
          <span className="text-[10px] text-slate-300 font-semibold">({formattedDate})</span>
          <ChevronUp size={14} className="text-amber-300" />
        </button>
      </div>
    );
  }

  return (
    <div className={cn("absolute left-2 right-2 z-30 pointer-events-auto transition-all duration-300", bottomClass)}>
      <div className="bg-[#0B132B]/98 text-white backdrop-blur-xl border border-slate-700/80 rounded-2xl sm:rounded-3xl shadow-2xl p-2.5 sm:px-3.5 sm:py-3 overflow-hidden ring-1 ring-amber-400/20">
        
        {/* Main Bar Row (Compact View) */}
        <div className="flex items-center justify-between gap-2.5">
          
          {/* Left: Indicator & Quick Overview */}
          <div 
            onClick={() => setIsExpanded(prev => !prev)}
            className="flex items-center gap-2.5 cursor-pointer hover:opacity-90 transition-opacity min-w-0 flex-1"
          >
            {/* Saw icon badge */}
            <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0 shadow-inner">
              <Disc size={17} className="text-amber-400 animate-[spin_12s_linear_infinite]" />
            </div>

            {/* Label, Date & Total */}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-amber-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse inline-block" />
                  Ganti Gergaji
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/40 text-amber-200 font-bold">
                  {formattedDate}
                </span>
                {summary.activeMachinesCount > 0 ? (
                  <span className="text-[10px] text-slate-300 font-medium hidden sm:inline">
                    • {summary.activeMachinesCount} mesin ganti
                  </span>
                ) : (
                  <span className="text-[10px] text-emerald-400 font-medium hidden sm:inline">
                    • Semua Normal
                  </span>
                )}
              </div>

              {/* Metric Values & Live Ticker */}
              <div className="flex items-baseline gap-2.5 mt-0.5 min-w-0">
                <div className="flex items-baseline gap-1 shrink-0">
                  <span className="text-lg sm:text-xl font-black font-mono text-white tracking-tight">
                    {summary.grandTotal}
                  </span>
                  <span className="text-[11px] font-extrabold text-amber-300">Total Harian</span>
                </div>

                {/* Machines Ticker */}
                <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-300 truncate border-l border-slate-700 pl-2.5">
                  {activeChangeItems.length > 0 ? (
                    activeChangeItems.slice(0, 4).map((m, idx) => (
                      <span key={"ticker-" + m.mesin} className="flex items-center gap-1">
                        <strong className="text-white font-black">{m.mesin}:</strong>
                        <span className="text-amber-300 font-mono font-extrabold">{m.totalGantiHarian}x</span>
                        {idx < Math.min(activeChangeItems.length - 1, 3) && <span className="text-slate-500 ml-1">•</span>}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400 italic">Semua gergaji beroperasi normal</span>
                  )}
                  {activeChangeItems.length > 4 && (
                    <span className="text-amber-400 font-bold">+{activeChangeItems.length - 4} mesin</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Quick date switch button if viewing another date */}
            {activeDate !== selectedDate && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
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

            {/* Toggle Drawer */}
            <button
              onClick={() => setIsExpanded(prev => !prev)}
              className={cn(
                "px-2.5 sm:px-3 py-1.5 rounded-xl border transition-all text-xs font-bold flex items-center gap-1.5",
                isExpanded 
                  ? "bg-amber-400 text-slate-950 border-amber-300 shadow-md font-black" 
                  : "bg-slate-800/90 border-slate-700 text-white hover:bg-slate-700"
              )}
              title={isExpanded ? "Tutup Rincian" : "Lihat Rincian Mesin & Keterangan"}
            >
              <Layers size={13} className={isExpanded ? "text-slate-950" : "text-amber-400"} />
              <span className="text-[11px] font-bold">{isExpanded ? "Tutup" : "Rincian"}</span>
              {isExpanded ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </button>

            {/* Minimize button */}
            <button
              onClick={() => setMinimized(true)}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title="Kecilkan bar"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* =========================================================================
            EXPANDED DRAWER: Clean, Simple, Highly Legible Layout
            ========================================================================= */}
        {isExpanded && (
          <div className="mt-3 pt-3 border-t border-slate-700/80 space-y-2.5 animate-in fade-in slide-in-from-bottom-2 duration-200 max-h-[72vh] sm:max-h-[65vh] flex flex-col">
            
            {/* Header & Date Selector */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 border-b border-slate-700/60">
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-black text-amber-400 uppercase tracking-wide flex items-center gap-1.5">
                  <Wrench size={14} />
                  <span>Rincian Ganti Gergaji Sawmill</span>
                </span>
                <span className="text-xs font-bold text-slate-300 bg-slate-800 px-2 py-0.5 rounded-md border border-slate-700">
                  {summary.grandTotal}x Pergantian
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

            {/* Compact, High-Legibility KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-center">
              <div className="bg-slate-850/90 rounded-xl p-2 border border-slate-700/70 shadow-xs">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Total Pergantian</div>
                <div className="text-base sm:text-lg font-black text-amber-400 mt-0.5 font-mono">
                  {summary.grandTotal} <span className="text-[10px] font-normal text-slate-400">Kali</span>
                </div>
              </div>
              <div className="bg-slate-850/90 rounded-xl p-2 border border-slate-700/70 shadow-xs">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Mesin Aktif Ganti</div>
                <div className="text-base sm:text-lg font-black text-white mt-0.5 font-mono">
                  {summary.activeMachinesCount} <span className="text-[10px] font-normal text-slate-400">dari {summary.totalMachines}</span>
                </div>
              </div>
              <div className="bg-slate-850/90 rounded-xl p-2 border border-slate-700/70 shadow-xs">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Mesin Terbanyak</div>
                <div className="text-xs sm:text-sm font-black text-amber-300 mt-1 truncate">
                  {summary.topMachine && summary.topMachine.totalGantiHarian > 0 
                    ? `${summary.topMachine.mesin} (${summary.topMachine.totalGantiHarian}x)` 
                    : "-"}
                </div>
              </div>
              <div className="bg-slate-850/90 rounded-xl p-2 border border-slate-700/70 shadow-xs">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Alasan Dominan</div>
                <div className="text-xs sm:text-sm font-bold text-cyan-300 mt-1 truncate">
                  {summary.reasonTotals.tumpul > 0 || summary.reasonTotals.pecah > 0 
                    ? `Tumpul: ${summary.reasonTotals.tumpul}x • Pecah: ${summary.reasonTotals.pecah}x` 
                    : "Semua Normal"}
                </div>
              </div>
            </div>

            {/* Filter Search Input */}
            <div className="relative">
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

            {/* Machine Cards List: High Contrast, Clear Typography */}
            <div className="overflow-y-auto space-y-2 pr-1 max-h-[48vh] sm:max-h-[52vh]">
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
            <div className="pt-2 flex items-center justify-between text-xs text-slate-400 border-t border-slate-700/60 px-1">
              <span>Sumber: Sheet Gergaji Desember (Sawmill 2026)</span>
              <button
                onClick={() => setIsExpanded(false)}
                className="text-amber-400 hover:text-amber-300 font-bold text-xs flex items-center gap-1"
              >
                <span>Tutup Rincian</span>
                <ChevronUp size={14} />
              </button>
            </div>

          </div>
        )}

      </div>
    </div>
  );
}
