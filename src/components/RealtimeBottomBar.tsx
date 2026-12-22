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
      return { 
        total: 0, 
        totalUtama: 0,
        totalInput: 0,
        persenUtama: 0,
        persenTotal: 0,
        topMachine: null as RealtimeTodayData | null, 
        avgSpeed: 0, 
        count: 0 
      };
    }
    let total = 0;
    let totalUtama = 0;
    let totalInput = 0;
    let sumSpeed = 0;
    let speedCount = 0;
    let topMachine: RealtimeTodayData | null = null;

    data.forEach(item => {
      total += item.total;
      totalUtama += item.utama;
      const inputLog = item.inputAktual > 0 ? item.inputAktual : (item.total > 0 ? item.total / 0.62 : 0);
      totalInput += inputLog;

      if (item.m3PerJam > 0) {
        sumSpeed += item.m3PerJam;
        speedCount++;
      }
      if (!topMachine || item.total > topMachine.total) {
        topMachine = item;
      }
    });

    const persenUtama = totalInput > 0 ? (totalUtama / totalInput) * 100 : 0;
    const persenTotal = totalInput > 0 ? (total / totalInput) * 100 : 0;

    return {
      total,
      totalUtama,
      totalInput,
      persenUtama,
      persenTotal,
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
            {/* Quick KPI stats: Output, Utama, % Utama, % Total */}
            <div className="grid grid-cols-4 gap-1.5 text-center shrink-0">
              <div className="bg-slate-800/90 rounded-xl p-2 border border-emerald-500/30">
                <div className="text-[8.5px] uppercase font-bold text-emerald-300/80">Output</div>
                <div className="text-xs sm:text-sm font-black text-emerald-400 font-mono mt-0.5">
                  {summary.total.toFixed(2)} <span className="text-[8px] font-normal text-slate-300">m³</span>
                </div>
              </div>
              <div className="bg-slate-800/90 rounded-xl p-2 border border-blue-500/30">
                <div className="text-[8.5px] uppercase font-bold text-blue-300/80">Utama</div>
                <div className="text-xs sm:text-sm font-black text-blue-400 font-mono mt-0.5">
                  {summary.totalUtama.toFixed(2)} <span className="text-[8px] font-normal text-slate-300">m³</span>
                </div>
              </div>
              <div className="bg-slate-800/90 rounded-xl p-2 border border-blue-500/30">
                <div className="text-[8.5px] uppercase font-bold text-blue-300/80">% Utama</div>
                <div className="text-xs sm:text-sm font-black text-blue-300 font-mono mt-0.5">
                  {summary.persenUtama.toFixed(2)}%
                </div>
              </div>
              <div className="bg-slate-800/90 rounded-xl p-2 border border-emerald-500/30">
                <div className="text-[8.5px] uppercase font-bold text-emerald-300/80">% Total</div>
                <div className="text-xs sm:text-sm font-black text-emerald-300 font-mono mt-0.5">
                  {summary.persenTotal.toFixed(2)}%
                </div>
              </div>
            </div>

            {/* Quick sub-info */}
            <div className="flex items-center justify-between text-[9.5px] text-slate-400 px-1 shrink-0 bg-white/5 py-1 rounded-lg border border-white/5">
              <span>Rata Kecepatan: <strong className="text-cyan-300 font-mono">{summary.avgSpeed.toFixed(2)} m³/h</strong></span>
              <span><strong className="text-emerald-400 font-mono">{summary.count}</strong> Mesin Berjalan</span>
            </div>

            {/* Subheader */}
            <div className="flex items-center justify-between text-[11px] font-bold text-white/80 px-1 shrink-0">
              <span className="uppercase tracking-wider">RINCIAN DATA PER MESIN</span>
              <span className="text-[10px] text-emerald-400 font-normal">Data live setengah hari</span>
            </div>

            {/* Grid of machines with Output, Utama, % Utama, % Total */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 overflow-y-auto pr-1 flex-1 min-h-[160px] max-h-[44vh]">
              {data.map((item, idx) => {
                const machineNum = item.mesin.replace(/\D/g, "") || String(idx + 1);
                const inputLog = item.inputAktual > 0 ? item.inputAktual : (item.total > 0 ? item.total / 0.62 : 0);
                const pctUtama = inputLog > 0 
                  ? ((item.utama / inputLog) * 100).toFixed(2) + "%" 
                  : (item.persenUtama || "0.00%");
                const pctTotal = inputLog > 0 
                  ? ((item.total / inputLog) * 100).toFixed(2) + "%" 
                  : (item.persenTotal || "0.00%");

                return (
                  <div 
                    key={"bottom-bar-" + item.mesin}
                    className="bg-slate-900/85 hover:bg-slate-800/90 border border-slate-700/80 hover:border-emerald-500/40 rounded-xl p-2 sm:p-2.5 flex flex-col justify-between transition-all shadow-sm"
                  >
                    {/* Top Row: Machine badge & speed */}
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-700/60">
                      <div className="flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-md bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-black text-[10px] flex items-center justify-center shrink-0">
                          {machineNum}
                        </span>
                        <span className="font-black text-white text-xs">{item.mesin}</span>
                      </div>
                      {item.m3PerJam > 0 && (
                        <span className="text-[8.5px] text-cyan-300 font-mono bg-cyan-950/70 px-1 py-0.5 rounded border border-cyan-800/40">
                          {item.m3PerJam.toFixed(2)} m³/h
                        </span>
                      )}
                    </div>

                    {/* 4 Metrics Grid: Output, Utama, % Utama, % Total */}
                    <div className="grid grid-cols-2 gap-1.5 pt-2">
                      {/* 1. Output */}
                      <div className="bg-slate-800/90 rounded-lg p-1.5 border border-slate-700/50">
                        <div className="text-[8px] uppercase font-bold text-emerald-300/80">Output</div>
                        <div className="text-emerald-400 font-mono font-black text-[11px] sm:text-xs leading-tight">
                          {item.total.toFixed(2)} <span className="text-[7.5px] font-normal text-slate-400">m³</span>
                        </div>
                      </div>

                      {/* 2. Utama */}
                      <div className="bg-slate-800/90 rounded-lg p-1.5 border border-slate-700/50">
                        <div className="text-[8px] uppercase font-bold text-blue-300/80">Utama</div>
                        <div className="text-blue-400 font-mono font-black text-[11px] sm:text-xs leading-tight">
                          {item.utama.toFixed(2)} <span className="text-[7.5px] font-normal text-slate-400">m³</span>
                        </div>
                      </div>

                      {/* 3. % Utama */}
                      <div className="bg-slate-800/90 rounded-lg p-1.5 border border-slate-700/50">
                        <div className="text-[8px] uppercase font-bold text-blue-300/80">% Utama</div>
                        <div className="text-blue-300 font-mono font-black text-[11px] sm:text-xs leading-tight">
                          {pctUtama}
                        </div>
                      </div>

                      {/* 4. % Total */}
                      <div className="bg-slate-800/90 rounded-lg p-1.5 border border-slate-700/50">
                        <div className="text-[8px] uppercase font-bold text-emerald-300/80">% Total</div>
                        <div className="text-emerald-300 font-mono font-black text-[11px] sm:text-xs leading-tight">
                          {pctTotal}
                        </div>
                      </div>
                    </div>

                    {/* Sub-info: Input Log */}
                    <div className="pt-1.5 mt-1.5 border-t border-slate-700/40 flex items-center justify-between text-[8px] text-slate-400">
                      <span>Input Log:</span>
                      <span className="font-mono text-slate-300 font-medium">{inputLog.toFixed(2)} m³</span>
                    </div>
                  </div>
                );
              })}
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
