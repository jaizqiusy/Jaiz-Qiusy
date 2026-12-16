import React, { useState, useMemo, useEffect } from "react";
import { GergajiItemData } from "../services/sheetService";
import { 
  Disc, 
  ChevronUp, 
  ChevronDown, 
  X, 
  Layers, 
  Calendar, 
  AlertTriangle, 
  CheckCircle2, 
  Wrench,
  Sparkles,
  Info,
  Maximize2,
  Minimize2,
  Search
} from "lucide-react";
import { cn } from "../lib/utils";

interface GergajiBottomBarProps {
  data: GergajiItemData[];
  selectedDate: string; // YYYY-MM-DD
  isVisible?: boolean;
  bottomClass?: string; // Positioning class, e.g. "bottom-[3.8rem]" or "bottom-[7.4rem]"
  isMinimized?: boolean;
  onToggleMinimize?: (minimized: boolean) => void;
  minimizedPosition?: "left" | "right";
}

export default function GergajiBottomBar({
  data,
  selectedDate,
  isVisible = true,
  bottomClass = "bottom-[3.8rem]",
  isMinimized: controlledMinimized,
  onToggleMinimize,
  minimizedPosition = "left"
}: GergajiBottomBarProps) {
  const [internalMinimized, setInternalMinimized] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeDate, setActiveDate] = useState<string>(selectedDate);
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

  // Synchronize active date with selectedDate if selectedDate has data, or fallback
  useEffect(() => {
    // If selectedDate exists in data with entries, use it; otherwise allow user or auto-fallback
    const hasDataOnSelected = data.some(d => d.tanggal === selectedDate && d.totalGantiHarian > 0);
    if (hasDataOnSelected) {
      setActiveDate(selectedDate);
    } else if (latestActiveDate) {
      // Default to latest active date so user immediately sees live data
      setActiveDate(latestActiveDate);
    } else {
      setActiveDate(selectedDate);
    }
  }, [selectedDate, latestActiveDate, data]);

  // Available unique dates in the dataset sorted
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

  // Summary statistics for the active day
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

  // Formatted date string (e.g. 12 Des 2026)
  const formattedDate = useMemo(() => {
    if (!activeDate) return "-";
    try {
      const parts = activeDate.split("-");
      if (parts.length === 3) {
        const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
      }
    } catch (_) {}
    return activeDate;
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
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#181126]/95 text-white border border-amber-500/50 shadow-xl backdrop-blur-md text-xs font-bold hover:bg-[#231839] transition-all hover:scale-105 active:scale-95 group"
          title="Tampilkan Bar Ganti Gergaji"
        >
          <div className="relative flex items-center justify-center">
            <Disc size={14} className="text-amber-400 group-hover:rotate-90 transition-transform duration-500" />
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping absolute -top-0.5 -right-0.5" />
          </div>
          <span className="text-[10.5px] font-black uppercase tracking-wider text-amber-200">Ganti Gergaji:</span>
          <span className="text-amber-400 font-mono font-black">{summary.grandTotal}x</span>
          <span className="text-[9px] text-white/50">({formattedDate})</span>
          <ChevronUp size={13} className="text-amber-300/70" />
        </button>
      </div>
    );
  }

  return (
    <div className={cn("absolute left-2 right-2 z-30 pointer-events-auto transition-all duration-300", bottomClass)}>
      <div className="bg-[#120B24]/95 text-white backdrop-blur-lg border border-amber-500/35 rounded-2xl shadow-2xl p-2 sm:px-3 sm:py-2.5 overflow-hidden ring-1 ring-amber-500/20">
        
        {/* Main Bar Row */}
        <div className="flex items-center justify-between gap-2">
          
          {/* Left: Indicator & Quick Overview */}
          <div 
            onClick={() => setIsExpanded(prev => !prev)}
            className="flex items-center gap-2 cursor-pointer hover:opacity-90 transition-opacity min-w-0 flex-1"
          >
            {/* Saw icon badge */}
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500/25 to-orange-600/30 border border-amber-500/40 flex items-center justify-center shrink-0 shadow-inner">
              <Disc size={16} className="text-amber-400 animate-[spin_10s_linear_infinite]" />
            </div>

            {/* Label, Date & Total */}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-amber-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse inline-block" />
                  Ganti Gergaji
                </span>
                <span className="text-[9.5px] px-1.5 py-0.2 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-200 font-bold">
                  {formattedDate}
                </span>
                {summary.activeMachinesCount > 0 ? (
                  <span className="text-[9.5px] text-white/60 hidden sm:inline">
                    • {summary.activeMachinesCount} mesin berganti
                  </span>
                ) : (
                  <span className="text-[9.5px] text-emerald-300/80 hidden sm:inline">
                    • Tidak ada pergantian
                  </span>
                )}
              </div>

              {/* Metric Values & Live Ticker */}
              <div className="flex items-baseline gap-2 mt-0.5 min-w-0">
                <div className="flex items-baseline gap-1 shrink-0">
                  <span className="text-base sm:text-lg font-black font-mono text-white tracking-tight">
                    {summary.grandTotal}
                  </span>
                  <span className="text-[10px] font-bold text-amber-400">Total Harian</span>
                </div>

                {/* Machines Ticker */}
                <div className="hidden md:flex items-center gap-1.5 text-[10px] text-amber-200/80 truncate border-l border-white/10 pl-2">
                  {activeChangeItems.length > 0 ? (
                    activeChangeItems.slice(0, 4).map((m, idx) => (
                      <span key={"ticker-" + m.mesin} className="flex items-center gap-0.5">
                        <strong className="text-white font-bold">{m.mesin}:</strong>
                        <span className="text-amber-300 font-mono font-bold">{m.totalGantiHarian}x</span>
                        {idx < Math.min(activeChangeItems.length - 1, 3) && <span className="text-white/30 ml-1">•</span>}
                      </span>
                    ))
                  ) : (
                    <span className="text-white/40 italic">Semua gergaji beroperasi normal</span>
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
                  setActiveDate(selectedDate);
                }}
                className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 text-[9.5px] font-bold text-amber-200 transition-all flex items-center gap-1 hidden xs:flex"
                title="Sesuaikan dengan tanggal terpilih"
              >
                <Calendar size={11} />
                <span>Ikuti Filter</span>
              </button>
            )}

            {/* Toggle Drawer */}
            <button
              onClick={() => setIsExpanded(prev => !prev)}
              className={cn(
                "px-2 sm:px-2.5 py-1.5 rounded-xl border transition-all text-xs font-semibold flex items-center gap-1",
                isExpanded 
                  ? "bg-amber-500/25 border-amber-400/60 text-amber-300" 
                  : "bg-white/5 border-white/10 text-white/80 hover:bg-white/10 hover:text-white"
              )}
              title={isExpanded ? "Tutup Detail" : "Lihat Rincian Mesin & Keterangan"}
            >
              <Layers size={13} className="text-amber-400" />
              <span className="text-[11px] font-bold">{isExpanded ? "Tutup" : "Mesin"}</span>
              {isExpanded ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
            </button>

            {/* Minimize button */}
            <button
              onClick={() => setMinimized(true)}
              className="p-1.5 rounded-xl text-white/40 hover:text-white/90 hover:bg-white/10 transition-colors"
              title="Kecilkan bar"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Expandable Drawer: Displays machines, daily total, and full keterangan */}
        {isExpanded && (
          <div className="mt-2.5 pt-2.5 border-t border-white/10 space-y-2.5 animate-in fade-in slide-in-from-bottom-2 duration-200 max-h-[70vh] sm:max-h-[60vh] flex flex-col">
            
            {/* Drawer Header & Date Selector */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 border-b border-white/10">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Wrench size={13} />
                  <span>Rincian Ganti Gergaji Sawmill (Desember 2026)</span>
                </span>
                <span className="text-[10px] text-white/50">
                  {summary.grandTotal} Total Ganti Harian
                </span>
              </div>

              {/* Date Pills selector */}
              <div className="flex items-center gap-1 overflow-x-auto py-0.5 no-scrollbar">
                <span className="text-[10px] text-white/50 font-bold shrink-0 flex items-center gap-1">
                  <Calendar size={11} />
                  <span>Tgl:</span>
                </span>
                {availableDates.slice(0, 14).map(d => {
                  const dayNum = d.split("-")[2] ? parseInt(d.split("-")[2], 10) : d;
                  const isCur = d === activeDate;
                  return (
                    <button
                      key={"date-pill-" + d}
                      onClick={() => setActiveDate(d)}
                      className={cn(
                        "px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-all shrink-0",
                        isCur 
                          ? "bg-amber-500 text-slate-950 shadow-sm" 
                          : "bg-white/5 hover:bg-white/10 text-white/70"
                      )}
                      title={`Pilih tanggal ${d}`}
                    >
                      {dayNum}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick KPI Strip inside Drawer */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-center">
              <div className="bg-white/5 rounded-xl p-1.5 border border-white/5">
                <div className="text-[9px] uppercase tracking-wider text-white/60 font-bold">Total Pergantian</div>
                <div className="text-base font-black font-mono text-amber-400 mt-0.5">{summary.grandTotal} <span className="text-[9px] font-normal text-white/50">Kali</span></div>
              </div>
              <div className="bg-white/5 rounded-xl p-1.5 border border-white/5">
                <div className="text-[9px] uppercase tracking-wider text-white/60 font-bold">Mesin Aktif Ganti</div>
                <div className="text-base font-black font-mono text-white mt-0.5">{summary.activeMachinesCount} <span className="text-[9px] font-normal text-white/50">dari {summary.totalMachines}</span></div>
              </div>
              <div className="bg-white/5 rounded-xl p-1.5 border border-white/5">
                <div className="text-[9px] uppercase tracking-wider text-white/60 font-bold">Mesin Terbanyak</div>
                <div className="text-xs font-bold text-amber-300 mt-1 truncate">
                  {summary.topMachine ? `${summary.topMachine.mesin} (${summary.topMachine.totalGantiHarian}x)` : "-"}
                </div>
              </div>
              <div className="bg-white/5 rounded-xl p-1.5 border border-white/5">
                <div className="text-[9px] uppercase tracking-wider text-white/60 font-bold">Alasan Dominan</div>
                <div className="text-xs font-bold text-cyan-300 mt-1 truncate">
                  Tumpul: {summary.reasonTotals.tumpul}x • Pecah: {summary.reasonTotals.pecah}x
                </div>
              </div>
            </div>

            {/* Filter Search Input */}
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-white/40" />
              <input
                type="text"
                value={machineSearch}
                onChange={(e) => setMachineSearch(e.target.value)}
                placeholder="Cari mesin atau keterangan (contoh: BS 1, tumpul, pecah)..."
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-7 pr-3 py-1 text-xs text-white placeholder-white/40 focus:outline-none focus:border-amber-400/60"
              />
              {machineSearch && (
                <button 
                  onClick={() => setMachineSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/40 hover:text-white"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Machine Cards List / Table */}
            <div className="overflow-y-auto space-y-1.5 pr-1 max-h-60 sm:max-h-72">
              {filteredDrawerItems.length > 0 ? (
                filteredDrawerItems.map((item) => {
                  const hasChanges = item.totalGantiHarian > 0;
                  return (
                    <div 
                      key={"gergaji-row-" + item.mesin}
                      className={cn(
                        "rounded-xl p-2 border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs",
                        hasChanges
                          ? "bg-white/8 hover:bg-white/12 border-amber-500/30"
                          : "bg-white/3 hover:bg-white/6 border-white/5 opacity-70"
                      )}
                    >
                      {/* Left: Mesin info and Total */}
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className={cn(
                          "w-7 h-7 rounded-lg font-black text-xs flex items-center justify-center shrink-0 border",
                          hasChanges
                            ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                            : "bg-white/5 text-white/50 border-white/10"
                        )}>
                          {item.mesin.replace("BS", "").replace(".", "").trim() || "M"}
                        </span>
                        
                        <div>
                          <div className="font-bold text-white flex items-center gap-1.5">
                            <span>{item.mesin}</span>
                            {hasChanges ? (
                              <span className="px-1.5 py-0.2 rounded-md bg-amber-500/20 text-amber-300 font-mono font-black text-[10px] border border-amber-500/30">
                                {item.totalGantiHarian} Kali Ganti
                              </span>
                            ) : (
                              <span className="text-[10px] text-white/40 italic">
                                Normal (0)
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-white/40">
                            Kode: <span className="font-mono">{item.kodeUnik || "-"}</span>
                          </div>
                        </div>
                      </div>

                      {/* Right / Middle: Keterangan Ganti Gergaji */}
                      <div className="flex-1 sm:text-right min-w-0">
                        <div className="text-[10.5px] text-amber-100/90 font-medium break-words leading-tight">
                          <span className="text-[9px] uppercase tracking-wider text-white/40 block sm:inline mr-1">
                            Keterangan:
                          </span>
                          {item.keterangan !== "-" ? (
                            <span className="font-semibold text-amber-200">
                              {item.keterangan}
                            </span>
                          ) : (
                            <span className="text-white/40 italic">
                              Tidak ada ganti gergaji
                            </span>
                          )}
                        </div>

                        {/* Reason breakdown chips */}
                        {hasChanges && item.reasons && (
                          <div className="flex flex-wrap sm:justify-end gap-1 mt-1">
                            {item.reasons.tumpul > 0 && (
                              <span className="px-1.5 py-0.2 rounded bg-amber-500/15 border border-amber-500/25 text-[9px] text-amber-300 font-mono">
                                Tumpul: {item.reasons.tumpul}
                              </span>
                            )}
                            {item.reasons.pecah > 0 && (
                              <span className="px-1.5 py-0.2 rounded bg-rose-500/15 border border-rose-500/25 text-[9px] text-rose-300 font-mono">
                                Pecah: {item.reasons.pecah}
                              </span>
                            )}
                            {item.reasons.nebal > 0 && (
                              <span className="px-1.5 py-0.2 rounded bg-cyan-500/15 border border-cyan-500/25 text-[9px] text-cyan-300 font-mono">
                                Nebal: {item.reasons.nebal}
                              </span>
                            )}
                            {item.reasons.nipis > 0 && (
                              <span className="px-1.5 py-0.2 rounded bg-indigo-500/15 border border-indigo-500/25 text-[9px] text-indigo-300 font-mono">
                                Nipis: {item.reasons.nipis}
                              </span>
                            )}
                            {item.reasons.kasar > 0 && (
                              <span className="px-1.5 py-0.2 rounded bg-purple-500/15 border border-purple-500/25 text-[9px] text-purple-300 font-mono">
                                Kasar: {item.reasons.kasar}
                              </span>
                            )}
                            {item.reasons.putus > 0 && (
                              <span className="px-1.5 py-0.2 rounded bg-red-500/15 border border-red-500/25 text-[9px] text-red-300 font-mono">
                                Putus: {item.reasons.putus}
                              </span>
                            )}
                            {item.reasons.kenaBatu > 0 && (
                              <span className="px-1.5 py-0.2 rounded bg-orange-500/15 border border-orange-500/25 text-[9px] text-orange-300 font-mono">
                                Batu: {item.reasons.kenaBatu}
                              </span>
                            )}
                            {item.reasons.kenaPaku > 0 && (
                              <span className="px-1.5 py-0.2 rounded bg-yellow-500/15 border border-yellow-500/25 text-[9px] text-yellow-300 font-mono">
                                Paku: {item.reasons.kenaPaku}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-4 text-white/50 text-xs">
                  Tidak ada data mesin gergaji yang cocok dengan pencarian "{machineSearch}".
                </div>
              )}
            </div>

            {/* Bottom Note */}
            <div className="pt-1 flex items-center justify-between text-[9.5px] text-white/40 border-t border-white/5 px-1">
              <span>Sumber: Sheet Gergaji Desember (Sawmill 2026)</span>
              <button
                onClick={() => setIsExpanded(false)}
                className="text-amber-400 hover:text-amber-300 font-bold"
              >
                Tutup Rincian ↑
              </button>
            </div>

          </div>
        )}

      </div>
    </div>
  );
}
