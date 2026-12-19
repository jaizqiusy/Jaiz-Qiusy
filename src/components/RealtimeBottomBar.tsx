import React, { useState, useMemo } from "react";
import { RealtimeTodayData } from "../services/sheetService";
import { Zap, ChevronDown, ArrowUpRight, X } from "lucide-react";
import { cn } from "../lib/utils";

interface RealtimeBottomBarProps {
  data: RealtimeTodayData[];
  onOpenRealtime: () => void;
  isVisible?: boolean;
  bottomClass?: string;
  isMinimized?: boolean;
  onToggleMinimize?: (minimized: boolean) => void;
}

export default function RealtimeBottomBar({
  data,
  onOpenRealtime,
  isVisible = true,
  bottomClass = "bottom-[3.8rem]",
  isMinimized: controlledMinimized,
  onToggleMinimize
}: RealtimeBottomBarProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [internalMinimized, setInternalMinimized] = useState(false);

  const isMinimized = controlledMinimized !== undefined ? controlledMinimized : internalMinimized;
  const setMinimized = (val: boolean) => {
    if (onToggleMinimize) {
      onToggleMinimize(val);
    } else {
      setInternalMinimized(val);
    }
  };

  // Compute metrics
  const summary = useMemo(() => {
    if (data.length === 0) {
      return { total: 0, topMachine: null as RealtimeTodayData | null, avgSpeed: 0, count: 0 };
    }
    let total = 0;
    let sumSpeed = 0;
    let speedCount = 0;
    let topMachine: RealtimeTodayData | null = null;

    data.forEach(item => {
      total += item.total;
      if (item.m3PerJam > 0) {
        sumSpeed += item.m3PerJam;
        speedCount++;
      }
      if (!topMachine || item.total > topMachine.total) {
        topMachine = item;
      }
    });

    return {
      total,
      topMachine,
      avgSpeed: speedCount > 0 ? sumSpeed / speedCount : 0,
      count: data.length
    };
  }, [data]);

  if (!isVisible || data.length === 0) return null;

  // Minimized state: Balon Mengambang dengan Simbol Kilat / Realtime
  if (isMinimized) {
    return (
      <div className={cn("fixed right-3 z-30 pointer-events-auto transition-all duration-300", bottomClass)}>
        <div className="flex flex-col items-end select-none group">
          {/* Balon Kata / Speech Bubble Callout */}
          <div 
            onClick={() => setMinimized(false)}
            className="relative mb-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 text-white font-black text-[9px] uppercase tracking-wider shadow-[0_4px_12px_rgba(16,185,129,0.4)] flex items-center gap-1.5 animate-bounce ring-1 ring-emerald-300/70 cursor-pointer hover:scale-105 transition-transform"
          >
            <span>Realtime 1/2 Hari</span>
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping inline-block" />
            <span className="bg-slate-950/80 text-emerald-300 px-1 py-0.2 rounded font-mono text-[9px] font-black">
              {summary.total.toFixed(1)} m³
            </span>
            {/* Balloon triangle tail pointing down */}
            <div className="absolute -bottom-1 right-4 w-2 h-2 bg-teal-500 rotate-45" />
          </div>

          {/* Balon Bulat dengan Simbol Petir / Realtime */}
          <button
            onClick={() => setMinimized(false)}
            className="w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-gradient-to-br from-[#064E3B] via-[#0F172A] to-[#022C22] border-2 border-emerald-400 shadow-[0_8px_25px_rgba(16,185,129,0.45)] ring-4 ring-emerald-400/25 flex items-center justify-center relative hover:scale-110 active:scale-95 transition-all cursor-pointer"
            title={`Realtime Setengah Hari: ${summary.total.toFixed(2)} m³ (${summary.count} Mesin) - Klik untuk buka rincian`}
          >
            <div className="relative flex items-center justify-center">
              <Zap 
                size={22} 
                className="text-amber-300 fill-amber-300 animate-pulse group-hover:scale-110 transition-transform duration-300" 
              />
            </div>

            {/* Counter badge on top left */}
            <span className="absolute -top-1 -left-1 min-w-[20px] h-5 px-1 rounded-full bg-emerald-500 text-white font-mono font-black text-[9px] flex items-center justify-center border-2 border-slate-900 shadow-md">
              {summary.total.toFixed(1)}m³
            </span>

            {/* Live pulsing dot on bottom left */}
            <span className="absolute bottom-0 left-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#0F172A] animate-ping" />
            <span className="absolute bottom-0 left-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#0F172A]" />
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
        <div className="bg-[#0C1524]/98 text-white backdrop-blur-xl border border-emerald-500/40 rounded-2xl sm:rounded-3xl shadow-2xl p-3 sm:p-4 overflow-hidden ring-1 ring-emerald-400/20 max-h-[80vh] flex flex-col">
          
          {/* Main Header Row */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10 shrink-0">
            {/* Left: Indicator & Total Output */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
                <Zap size={20} className="text-emerald-400 fill-emerald-400" />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="flex items-center gap-1 text-xs font-black uppercase tracking-wider text-emerald-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping inline-block" />
                    Realtime Setengah Hari
                  </span>
                  <span className="text-[10px] text-white/50">•</span>
                  <span className="text-[10px] text-emerald-200 font-bold">
                    {summary.count} Mesin Aktif
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-lg font-black text-white tracking-tight font-mono">
                    {summary.total.toFixed(2)} <span className="text-xs font-bold text-emerald-400">m³</span>
                  </span>
                  {summary.topMachine && (
                    <span className="text-[11px] text-white/70 truncate hidden xs:inline">
                      • Top: <strong className="text-amber-300">{summary.topMachine.mesin}</strong> ({summary.topMachine.total.toFixed(2)} m³)
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Buka Layar Penuh Tab Realtime */}
              <button
                onClick={onOpenRealtime}
                className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold flex items-center gap-1 shadow-md active:scale-95 transition-all"
                title="Buka halaman penuh Realtime"
              >
                <span>Halaman Penuh</span>
                <ArrowUpRight size={14} />
              </button>

              {/* Tutup & Kembalikan ke Balon */}
              <button
                onClick={() => setMinimized(true)}
                className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1 border border-white/10 transition-all active:scale-95"
                title="Tutup dan kembalikan ke balon"
              >
                <span>Tutup</span>
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Drawer Body Content */}
          <div className="mt-2.5 space-y-2.5 flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Quick KPI stats */}
            <div className="grid grid-cols-3 gap-1.5 text-center shrink-0">
              <div className="bg-white/5 rounded-xl p-2 border border-white/10">
                <div className="text-[9px] uppercase font-bold text-white/50">Total Produksi</div>
                <div className="text-base font-black text-emerald-400 font-mono mt-0.5">{summary.total.toFixed(2)} m³</div>
              </div>
              <div className="bg-white/5 rounded-xl p-2 border border-white/10">
                <div className="text-[9px] uppercase font-bold text-white/50">Rata Kecepatan</div>
                <div className="text-base font-black text-cyan-400 font-mono mt-0.5">{summary.avgSpeed.toFixed(2)} m³/h</div>
              </div>
              <div className="bg-white/5 rounded-xl p-2 border border-white/10">
                <div className="text-[9px] uppercase font-bold text-white/50">Mesin Berjalan</div>
                <div className="text-base font-black text-amber-300 font-mono mt-0.5">{summary.count} Unit</div>
              </div>
            </div>

            {/* Subheader */}
            <div className="flex items-center justify-between text-[11px] font-bold text-white/70 px-1 shrink-0">
              <span>OUTPUT PRODUKSI PER MESIN</span>
              <span className="text-[10px] text-emerald-400 font-normal">Data live setengah hari</span>
            </div>

            {/* Grid of machines */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 overflow-y-auto pr-1 flex-1 min-h-[140px] max-h-[38vh]">
              {data.map((item) => (
                <div 
                  key={"bottom-bar-" + item.mesin}
                  className="bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl p-2 flex items-center justify-between text-xs transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="w-6 h-6 rounded-lg bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 font-black text-[11px] flex items-center justify-center">
                      {item.mesin.replace("BS", "").replace(".", "").trim()}
                    </span>
                    <span className="font-bold text-white/90 text-xs">{item.mesin}</span>
                  </div>
                  <div className="text-right">
                    <div className="font-black text-emerald-400 text-xs font-mono">{item.total.toFixed(2)} m³</div>
                    <div className="text-[9px] text-white/50">Log: {(item.total > 0 ? (item.total / 0.62).toFixed(2) : "0.00")}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="pt-2 flex items-center justify-between text-xs text-white/60 border-t border-white/10 px-1 shrink-0">
              <button
                onClick={onOpenRealtime}
                className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 underline underline-offset-2"
              >
                <span>Buka Detail Lengkap Realtime</span>
                <ArrowUpRight size={13} />
              </button>

              <button
                onClick={() => setMinimized(true)}
                className="text-white/70 hover:text-white font-bold text-xs flex items-center gap-1 py-0.5 px-2 rounded-lg hover:bg-white/10 transition-colors"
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
