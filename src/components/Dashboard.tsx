import React, { useState, useRef, useMemo } from "react";
import { 
  TrendingUp, 
  Scale, 
  Calendar as CalendarIcon,
  ChevronDown, 
  Download, 
  Upload, 
  Zap, 
  LayoutGrid, 
  X, 
  Activity, 
  RefreshCw, 
  Send,
  CheckCircle,
  AlertCircle
} from "lucide-react";
import { Calculation } from "../App";
import { cn } from "../lib/utils";
import { motion, AnimatePresence } from "motion/react";
import { 
  checkRendemenComplete, 
  sendWhatsAppNotification, 
  isDateNotificationAlreadySent, 
  markDateNotificationSent 
} from "../services/notificationService";
import { formatIndoDate } from "../lib/dateUtils";
import { cleanupLegacyStorage, clearAllAppCache, clearBrowserCaches } from "../lib/safeStorage";
import { clearClientCsvCache } from "../services/sheetService";

interface DashboardProps {
  history: Calculation[];
  filteredHistory: Calculation[];
  selectedDate: string;
  onDateChange: (date: string) => void;
  onTabChange?: (tab: any) => void;
}

export default function Dashboard({ history, filteredHistory, selectedDate, onDateChange }: DashboardProps) {
  const [selectedMachine, setSelectedMachine] = useState("ALL");
  const [detailMachine, setDetailMachine] = useState<any | null>(null);
  const [isSendingWA, setIsSendingWA] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const dateInputRef = useRef<HTMLInputElement | null>(null);

  const completionStatus = useMemo(() => {
    return checkRendemenComplete(history, selectedDate);
  }, [history, selectedDate]);

  const isAlreadySent = isDateNotificationAlreadySent(selectedDate);

  const handleSendWA = async () => {
    if (isSendingWA) return;
    const dateStr = formatIndoDate(selectedDate, { day: 'numeric', month: 'long', year: 'numeric' });

    // 1. Validasi apakah data rendemen semua mesin sudah terisi lengkap dari database
    if (!completionStatus.isComplete) {
      alert(
        `⚠️ Data rendemen belum lengkap untuk semua mesin!\n\n` +
        `Tanggal: ${dateStr}\n` +
        `Mesin terisi: ${completionStatus.filledMachines} dari ${completionStatus.totalMachines || 8} mesin.\n` +
        `Mesin yang belum lengkap: ${completionStatus.missingMachines.join(", ") || "Belum ada data input/output"}.\n\n` +
        `Notifikasi WA hanya dikirim sekali ketika data rendemen semua mesin sudah terisi lengkap dari database pada Google Drive.`
      );
      return;
    }

    // 2. Cek apakah notifikasi untuk tanggal ini sudah pernah terkirim
    let confirmMsg = `Kirim notifikasi selesai ke nomor WhatsApp yang terdaftar?\n\n📅 Tanggal: ${dateStr}\n⚙️ Semua mesin (${completionStatus.totalMachines} unit) sudah terisi lengkap.`;
    if (isAlreadySent) {
      confirmMsg = `⚠️ Notifikasi untuk tanggal ${dateStr} sudah pernah terkirim ke no WA yang terdaftar.\n\nApakah Anda yakin ingin mengirim ulang notifikasi?`;
    }

    if (!window.confirm(confirmMsg)) return;

    try {
      setIsSendingWA(true);
      markDateNotificationSent(selectedDate);
      await sendWhatsAppNotification(history, selectedDate, isAlreadySent);
      alert(`✅ Notifikasi WA berhasil dikirim ke nomor yang terdaftar untuk tanggal ${dateStr}!`);
    } catch (error) {
      alert("Gagal mengirim Notifikasi WA.");
    } finally {
      setIsSendingWA(false);
    }
  };

  const machines = [
    "ALL",
    "BS 1", "BS 2", "BS 3", "BS 4", "BS 5", "BS 6", "BS 7", "BS 8",
    "PONI A", "PONI B"
  ];

  // Format YYYY-MM-DD -> DD/MM/YYYY for display matching the mockup
  const formattedDisplayDate = (() => {
    if (!selectedDate) return "-";
    const parts = selectedDate.split("-");
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return formatIndoDate(selectedDate, { day: "2-digit", month: "2-digit", year: "numeric" });
  })();

  const openDatePicker = () => {
    const input = dateInputRef.current;
    if (!input) return;
    try {
      if (typeof (input as any).showPicker === "function") {
        (input as any).showPicker();
      } else {
        input.focus();
        input.click();
      }
    } catch {
      input.focus();
      input.click();
    }
  };

  // Calculate stats for the selected date based on GAS logic
  const bsData = filteredHistory.filter(item => /^BS\s*[1-8]$/i.test(item.machine) || /^BS[1-8]$/i.test(item.machine));
  
  const displayData = selectedMachine === "ALL" 
    ? bsData 
    : filteredHistory.filter(item => item.machine.replace(/\s/g, "").toUpperCase() === selectedMachine.replace(/\s/g, "").toUpperCase());

  const totalInput = displayData.reduce((acc, curr) => acc + curr.input, 0);
  const totalOutput = displayData.reduce((acc, curr) => acc + curr.output, 0);
  const totalUtama = displayData.reduce((acc, curr) => acc + curr.utama, 0);
  
  const avgRendemen = totalInput > 0 ? (totalUtama / totalInput) * 100 : 0;
  
  // Running Grid Data for BS 1-8
  const runningGridData = Array.from({ length: 8 }, (_, i) => {
    const name = `BS${i + 1}`;
    const machineEntries = bsData.filter(item => item.machine.replace(/\s/g, "").toUpperCase() === name);
    
    const tInput = machineEntries.reduce((acc, curr) => acc + curr.input, 0);
    const tUtama = machineEntries.reduce((acc, curr) => acc + curr.utama, 0);
    const tTurunan = machineEntries.reduce((acc, curr) => acc + curr.turunan, 0);
    const tLokal = machineEntries.reduce((acc, curr) => acc + curr.lokal, 0);
    const tOutput = machineEntries.reduce((acc, curr) => acc + curr.output, 0);
    const tAchievement = machineEntries.length > 0 ? (machineEntries.reduce((acc, curr) => acc + curr.achievement, 0) / machineEntries.length) * 10 : 0;
    const aYield = tInput > 0 ? (tUtama / tInput) * 100 : 0;

    return {
      name,
      active: tOutput > 0,
      yield: aYield,
      input: tInput,
      output: tOutput,
      utama: tUtama,
      turunan: tTurunan,
      lokal: tLokal,
      achievement: Math.min(10, tAchievement)
    };
  });

  const machinesRunning = runningGridData.filter(r => r.active).length;

  // Main Machines (Poni A, Poni B, Breakdown)
  const mainMachines = [
    { id: "PA", name: "Poni A", line: "Line 1", color: "text-blue-600", bg: "bg-blue-100", search: ["PONIA", "PONI A", "PONI_A"] },
    { id: "PB", name: "Poni B", line: "Line 2", color: "text-green-600", bg: "bg-green-100", search: ["PONIB", "PONI B", "PONI_B"] },
    { id: "BD", name: "Break", line: "System", color: "text-red-600", bg: "bg-red-100", search: ["BREAKDOWN", "BREAK", "BD", "SYSTEM", "DOWNTIME"] }
  ].map(m => {
    const machineEntries = filteredHistory.filter(item => {
      const mName = item.machine.toUpperCase();
      return m.search.some(s => 
        mName === s.toUpperCase() || 
        mName === s.replace(/\s/g, "").toUpperCase() ||
        mName.includes(s.toUpperCase())
      );
    });
    
    const tInput = machineEntries.reduce((acc, curr) => acc + curr.input, 0);
    const tUtama = machineEntries.reduce((acc, curr) => acc + curr.utama, 0);
    const tTurunan = machineEntries.reduce((acc, curr) => acc + curr.turunan, 0);
    const tLokal = machineEntries.reduce((acc, curr) => acc + curr.lokal, 0);
    const tOutput = machineEntries.reduce((acc, curr) => acc + curr.output, 0);
    const tAchievement = machineEntries.length > 0 ? (machineEntries.reduce((acc, curr) => acc + curr.achievement, 0) / machineEntries.length) * 10 : 0;
    const aYield = tInput > 0 ? (tUtama / tInput) * 100 : 0;

    return {
      ...m,
      input: tInput,
      utama: tUtama,
      turunan: tTurunan,
      lokal: tLokal,
      output: tOutput,
      yield: aYield,
      active: tOutput > 0,
      achievement: Math.min(10, tAchievement)
    };
  });

  const totalActiveUnits = machinesRunning + mainMachines.filter(m => m.active).length;

  return (
    <div className="space-y-3 pb-6">
      {/* Date & Live Bar */}
      <div className="space-y-2.5">
        <div 
          onClick={openDatePicker}
          className="relative bg-white/85 backdrop-blur-md rounded-[20px] shadow-[0_8px_24px_rgba(15,23,42,0.12)] px-3.5 py-2.5 flex items-center justify-between border border-white/80 cursor-pointer hover:bg-white/95 transition-all"
        >
          <div className="flex items-center min-w-0">
            <div className="w-8 h-8 rounded-xl bg-purple-50 border border-purple-200/80 flex items-center justify-center text-[#7C3AED] shrink-0">
              <CalendarIcon size={16} strokeWidth={2.2} />
            </div>
            <span className="ml-3 text-[13px] font-black text-[#0F172A] tracking-tight tabular-nums">
              {formattedDisplayDate}
            </span>
            <span className="h-5 w-px bg-slate-200 mx-3 shrink-0" />
            <CalendarIcon size={15} className="text-slate-700 shrink-0" />
            {/* Hidden native date input anchored cleanly */}
            <input 
              ref={dateInputRef}
              type="date" 
              value={selectedDate}
              onChange={(e) => onDateChange(e.target.value)}
              aria-label="Pilih Tanggal Produksi"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0 pointer-events-none">
            <span className="bg-emerald-50 px-2.5 py-1 rounded-lg text-[10px] font-black text-[#16A34A] uppercase tracking-wider">
              LIVE
            </span>
            <ChevronDown size={15} className="text-slate-400" />
          </div>
        </div>

        {/* Machine Filter Chips - All machines fit in 1 screen with responsive sizing */}
        <div className="flex items-center justify-between w-full gap-0.5 sm:gap-1 overflow-x-hidden pb-0.5">
          {machines.map((m, idx) => {
            // Apply exact CSS from focus-mode metadata for button 1 and button 2
            let buttonStyle: React.CSSProperties = {
              height: "22.78px",
              fontSize: "7px",
            };

            if (idx === 0) {
              // CSS selector 1: button:nth-of-type(1)
              buttonStyle = {
                width: "35.69px",
                height: "22.78px",
                textAlign: "center",
                fontSize: "7px",
                flexShrink: 0,
              };
            } else if (idx === 1) {
              // CSS selector 3: button:nth-of-type(2)
              buttonStyle = {
                width: "33.38px",
                height: "22.78px",
                textAlign: "justify",
                fontSize: "7px",
                textDecorationLine: "line-through",
                flexShrink: 0,
              };
            }

            return (
              <button
                key={m}
                onClick={() => setSelectedMachine(m)}
                style={buttonStyle}
                className={cn(
                  "rounded-md font-black tracking-tighter uppercase transition-all border flex items-center justify-center p-0 leading-none",
                  idx > 1 ? "flex-1 min-w-0" : "",
                  selectedMachine === m 
                    ? "bg-[#0B132B] text-white border-[#0B132B] shadow-[0_2px_6px_rgba(11,19,43,0.2)]" 
                    : "bg-white/85 backdrop-blur-md text-slate-700 border-white/80 shadow-[0_2px_6px_rgba(15,23,42,0.06)] hover:bg-white hover:text-slate-900"
                )}
                title={m}
              >
                <span className="truncate px-0.5 pointer-events-none">
                  {m}
                </span>
              </button>
            );
          })}
        </div>

        {/* Primary WhatsApp Notification Button - Hanya muncul ketika rendemen semua mesin pada beranda utama sudah ada datanya */}
        <AnimatePresence>
          {completionStatus.isComplete && (
            <motion.div
              initial={{ opacity: 0, height: 0, y: -8 }}
              animate={{ opacity: 1, height: "auto", y: 0 }}
              exit={{ opacity: 0, height: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              <button 
                onClick={handleSendWA}
                disabled={isSendingWA}
                style={{
                  height: "33px",
                  width: "420.84px",
                  maxWidth: "100%",
                }}
                className={cn(
                  "w-full max-w-[420.84px] h-[33px] py-1 px-4 text-white rounded-full text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(34,197,94,0.3)] active:scale-[0.98] cursor-pointer",
                  isAlreadySent
                    ? "bg-gradient-to-r from-[#16A34A] to-[#0D9488] hover:from-[#15803D] hover:to-[#0F766E]"
                    : "bg-gradient-to-r from-[#22C55E] to-[#16A34A] hover:from-[#16A34A] hover:to-[#15803D]"
                )}
                title={
                  isAlreadySent
                    ? "Notifikasi sudah terkirim sekali ke nomor WA terdaftar. Klik jika ingin mengirim ulang."
                    : "Semua 11 mesin beranda sudah ada datanya. Klik untuk kirim notifikasi ke nomor WA terdaftar."
                }
              >
                {isAlreadySent ? (
                  <CheckCircle size={16} strokeWidth={2.4} className="text-white shrink-0" />
                ) : (
                  <Send size={16} strokeWidth={2.4} className={cn("shrink-0", isSendingWA ? "animate-bounce" : "")} />
                )}
                <span>
                  {isSendingWA 
                    ? "Mengirim..." 
                    : isAlreadySent 
                    ? "Notif Selesai Terkirim (WA)" 
                    : "Kirim Notif Selesai (WA)"}
                </span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Stat Cards Grid (2x2) */}
      <div className="grid grid-cols-2 gap-3 pt-0.5">
        <StatCard 
          label="Total Input"
          value={totalInput.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          unit="M3"
          icon={<Download className="text-white" size={20} strokeWidth={2.3} />}
          gradient="from-[#2F75F9] to-[#1350D1]"
          shadow="shadow-[0_10px_24px_rgba(21,80,209,0.24)]"
        />
        <StatCard 
          label="Total Output"
          value={totalOutput.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          unit="M3"
          icon={<Upload className="text-white" size={20} strokeWidth={2.3} />}
          gradient="from-[#15B151] to-[#0B8038]"
          shadow="shadow-[0_10px_24px_rgba(11,128,56,0.24)]"
        />
        <StatCard 
          label="UTAMA"
          value={avgRendemen.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          unit="%"
          subLabel={selectedMachine === "ALL" ? "BS 1 - 8" : selectedMachine}
          icon={<TrendingUp className="text-white" size={20} strokeWidth={2.3} />}
          gradient="from-[#7B1FA2] to-[#4A148C]"
          shadow="shadow-[0_10px_24px_rgba(74,20,140,0.24)]"
        />
        <StatCard 
          label={selectedMachine === "ALL" ? "Mesin Berjalan" : "Status Mesin"}
          value={selectedMachine === "ALL" ? machinesRunning.toString() : (totalOutput > 0 ? "1" : "0")}
          unit={selectedMachine === "ALL" ? "UNIT" : "ACTIVE"}
          icon={<Zap className="text-white" size={20} strokeWidth={2.3} />}
          gradient="from-[#F97316] to-[#E65100]"
          shadow="shadow-[0_10px_24px_rgba(230,81,0,0.24)]"
        />
      </div>

      {/* Unified Production Monitor Frame */}
      <div className="bg-white/88 backdrop-blur-md rounded-[28px] shadow-[0_10px_30px_rgba(15,23,42,0.14)] border border-white/80 overflow-hidden">
        {/* Unified Header matching the mockup */}
        <div className="p-4 sm:p-5 flex items-center justify-between border-b border-slate-100/80">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-[#0B1730] text-white flex items-center justify-center shadow-[0_6px_16px_rgba(11,23,48,0.25)] shrink-0">
              <Activity size={22} strokeWidth={2.4} />
            </div>
            <div>
              <h3 className="text-[17px] sm:text-xl font-black text-[#0F172A] leading-tight tracking-tight">
                Status Produksi
              </h3>
              <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mt-1 flex items-center gap-1.5">
                <span className="w-2 h-2 bg-[#22C55E] rounded-full animate-pulse inline-block" />
                <span>MONITORING REAL-TIME</span>
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider leading-none mb-1">
              TOTAL UNIT
            </span>
            <span className="text-xl font-black text-[#0F172A] leading-none tabular-nums">
              {totalActiveUnits}
            </span>
          </div>
        </div>

        {/* Section 1: BS Machines Grid */}
        <div className="p-4 sm:p-5 border-b border-slate-100/80">
          <div className="flex items-center justify-between mb-3.5">
            <div className="flex items-center gap-2">
              <div className="bg-amber-50 p-1.5 rounded-lg border border-amber-100">
                <Zap className="text-amber-500 fill-amber-500" size={14} />
              </div>
              <h4 className="text-[11px] font-black text-slate-400 uppercase tracking-widest">BS Line 1 - 8</h4>
            </div>
            <div className="text-[9.5px] font-black text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-lg uppercase">
              {machinesRunning}/8 Active
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {runningGridData.map((item) => (
              <motion.div 
                key={item.name} 
                whileHover={item.active ? { scale: 1.04, backgroundColor: "#f0fdf4" } : {}}
                whileTap={item.active ? { scale: 0.96 } : {}}
                onClick={() => item.active && setDetailMachine(item)}
                className={cn(
                  "flex flex-col items-center justify-center p-1.5 sm:p-2.5 rounded-2xl border transition-all relative group overflow-hidden",
                  item.active 
                    ? "bg-white border-emerald-200/80 shadow-sm cursor-pointer hover:border-emerald-300" 
                    : "bg-slate-50/70 border-slate-100 opacity-45 grayscale"
                )}
              >
                {item.active && (
                  <div className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                )}
                <div className="w-full bg-slate-50/70 py-0.5 sm:py-1 border-b border-slate-100 rounded-t-xl mb-1 text-center">
                  <p className="text-[10px] sm:text-[11px] font-black text-slate-800 uppercase tracking-wider">{item.name}</p>
                </div>
                <div className="pb-1 relative w-full flex justify-center">
                  <p className={cn(
                      "text-sm sm:text-[17px] font-black leading-none tracking-tighter truncate tabular-nums",
                      item.active ? "text-slate-900" : "text-slate-300"
                    )}
                  >
                    {item.yield.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    <span className="text-[9px] font-bold ml-0.5">%</span>
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Section 2: Main Units List */}
        <div className="p-4 sm:p-5 bg-slate-50/40">
          <div className="flex items-center justify-between mb-3.5">
            <div className="flex items-center gap-2">
              <div className="bg-blue-50 p-1.5 rounded-lg border border-blue-100">
                <LayoutGrid className="text-blue-600" size={14} />
              </div>
              <h4 className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Main Station Status</h4>
            </div>
            <div className="bg-blue-50 text-blue-600 text-[9px] font-black px-2.5 py-1 rounded-lg uppercase tracking-wider border border-blue-100">
              High Capacity
            </div>
          </div>
          
          <div className="space-y-2">
            {mainMachines.map((item) => (
              <motion.div 
                key={item.id} 
                whileHover={item.active ? { x: 3 } : {}}
                whileTap={item.active ? { scale: 0.98 } : {}}
                onClick={() => item.active && setDetailMachine(item)}
                className={cn(
                  "flex items-center justify-between p-3 rounded-2xl border transition-all",
                  item.active 
                    ? "bg-[#0B1730] border-slate-800 shadow-md cursor-pointer hover:border-blue-700/50" 
                    : "bg-[#0B1730]/40 border-slate-800/10 opacity-45 grayscale"
                )}
              >
                <div className="flex items-center gap-3">
                  <div className={cn(
                    item.active ? "bg-blue-900/50 text-blue-200 border-blue-800/50" : "bg-slate-800/50 text-slate-500 border-slate-700/30", 
                    "p-2 rounded-xl font-black text-xs w-10 h-10 flex items-center justify-center shadow-inner border"
                  )}>
                    {item.id}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <p className="text-base font-black text-white leading-none tracking-tight">{item.name}</p>
                      {item.active && <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />}
                    </div>
                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                      {item.line}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3.5">
                  <div className="text-right">
                    <p className="text-sm font-black text-white leading-none tracking-tighter tabular-nums">
                      {item.output.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <p className="text-[8px] font-black text-slate-400 uppercase mt-0.5">OUTPUT</p>
                  </div>
                  <div className={cn(
                    "min-w-[52px] text-center px-2 py-1.5 rounded-xl text-[10px] font-black border tabular-nums",
                    item.active ? "bg-indigo-900/40 text-indigo-300 border-indigo-800/50" : "bg-slate-800/30 text-slate-500 border-slate-700/30"
                  )}>
                    {item.yield.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>

      {/* Machine Detail Modal */}
      <AnimatePresence>
        {detailMachine && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDetailMachine(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm cursor-pointer"
          >
            <motion.div 
              initial={{ opacity: 0, scale: 0.85, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.85, y: 10 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white w-full max-w-[320px] rounded-[28px] overflow-hidden shadow-2xl cursor-default"
            >
              <div className="p-5">
                <div className="flex justify-between items-center mb-5">
                  <div className="flex items-center gap-2.5">
                    <div className="bg-purple-100 p-2.5 rounded-2xl text-purple-900">
                      <Activity size={20} />
                    </div>
                    <div>
                      <h4 className="text-lg font-black text-gray-800 leading-none">{detailMachine.name}</h4>
                      <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mt-1">Detail Performa Mesin</p>
                    </div>
                  </div>
                  <motion.button 
                    whileTap={{ scale: 0.8, backgroundColor: "#f3f4f6" }}
                    onClick={() => setDetailMachine(null)}
                    className="p-2.5 bg-gray-100 hover:bg-gray-200 rounded-2xl transition-all"
                  >
                    <X size={20} className="text-gray-600" />
                  </motion.button>
                </div>

                <div className="grid grid-cols-2 gap-2 mb-2">
                  <div className="bg-blue-50 p-2 rounded-2xl border border-blue-100">
                    <p className="text-[8px] font-bold text-blue-400 uppercase tracking-widest mb-0.5">Total Input</p>
                    <p className="text-lg font-black text-blue-700 tabular-nums">{detailMachine.input.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-[8px] font-normal">M3</span></p>
                  </div>
                  <div className="bg-green-50 p-2 rounded-2xl border border-green-100">
                    <p className="text-[8px] font-bold text-green-400 uppercase tracking-widest mb-0.5">Total Output</p>
                    <p className="text-lg font-black text-green-700 tabular-nums">{detailMachine.output.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-[8px] font-normal">M3</span></p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 mb-2">
                  <div className="bg-gray-50 p-1.5 rounded-xl border border-gray-100 text-center">
                    <p className="text-[7px] font-bold text-gray-400 uppercase tracking-tighter mb-0.5">Utama</p>
                    <p className="text-[10px] font-black text-gray-800 tabular-nums">{detailMachine.utama.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                  </div>
                  <div className="bg-gray-50 p-1.5 rounded-xl border border-gray-100 text-center">
                    <p className="text-[7px] font-bold text-gray-400 uppercase tracking-tighter mb-0.5">Turunan</p>
                    <p className="text-[10px] font-black text-gray-800 tabular-nums">{detailMachine.turunan.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                  </div>
                  <div className="bg-gray-50 p-1.5 rounded-xl border border-gray-100 text-center">
                    <p className="text-[7px] font-bold text-gray-400 uppercase tracking-tighter mb-0.5">Lokal</p>
                    <p className="text-[10px] font-black text-gray-800 tabular-nums">{detailMachine.lokal.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mb-4">
                  <div className="bg-purple-900 p-3 rounded-[20px] text-white shadow-lg shadow-purple-200">
                    <div className="flex justify-between items-center mb-1">
                      <p className="text-[8px] font-bold text-purple-200 uppercase tracking-widest">Utama</p>
                      <TrendingUp size={10} className="text-purple-300" />
                    </div>
                    <div className="flex items-baseline gap-0.5">
                      <p className="text-xl font-black tracking-tighter tabular-nums">
                        {detailMachine.yield.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        <span className="text-[10px] font-bold ml-0.5">%</span>
                      </p>
                    </div>
                    <p className="text-[7px] font-medium text-purple-300 mt-1 leading-tight">Utama / Input</p>
                  </div>

                  <div className="bg-indigo-900 p-3 rounded-[20px] text-white shadow-lg shadow-indigo-200">
                    <div className="flex justify-between items-center mb-1">
                      <p className="text-[8px] font-bold text-indigo-200 uppercase tracking-widest">Total</p>
                      <Scale size={10} className="text-indigo-300" />
                    </div>
                    <div className="flex items-baseline gap-0.5">
                      <p className="text-xl font-black tracking-tighter tabular-nums">
                        {(detailMachine.input > 0 ? (detailMachine.output / detailMachine.input) * 100 : 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        <span className="text-[10px] font-bold ml-0.5">%</span>
                      </p>
                    </div>
                    <p className="text-[7px] font-medium text-indigo-300 mt-1 leading-tight">Total / Input</p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between p-2.5 bg-gray-50 rounded-xl">
                    <div className="flex items-center gap-2">
                      <div className="w-1 h-1 bg-green-500 rounded-full" />
                      <span className="text-[9px] font-bold text-gray-500 uppercase tracking-wider">Status Mesin</span>
                    </div>
                    <span className="text-[9px] font-black text-green-600 uppercase tracking-widest">Running</span>
                  </div>
                  <div className="flex items-center justify-between p-2.5 bg-gray-50 rounded-xl">
                    <div className="flex items-center gap-2">
                      <div className="w-1 h-1 bg-purple-500 rounded-full" />
                      <span className="text-[9px] font-bold text-gray-500 uppercase tracking-wider">Tanggal Data</span>
                    </div>
                    <span className="text-[9px] font-black text-gray-800 uppercase tracking-widest">
                      {formatIndoDate(selectedDate, { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                  </div>
                </div>

                <motion.button 
                  whileTap={{ scale: 0.96, y: 2 }}
                  onClick={() => setDetailMachine(null)}
                  className="w-full mt-3 py-2.5 bg-gray-900 text-white rounded-xl font-black uppercase tracking-widest text-[9px] hover:bg-gray-800 transition-all shadow-lg shadow-gray-200 active:shadow-none"
                >
                  Tutup Detail
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reset Data Section */}
      <div className="pt-4 border-t border-slate-200/70">
        <button 
          disabled={isResetting}
          onClick={async () => {
            if (!window.confirm("Hapus semua data lokal dan sinkronisasi ulang dari awal?")) return;
            setIsResetting(true);
            try {
              cleanupLegacyStorage();
              clearAllAppCache();
              clearClientCsvCache();
              const controller = new AbortController();
              const timeoutId = setTimeout(() => controller.abort(), 2000);
              await Promise.allSettled([
                clearBrowserCaches(),
                fetch('/api/clear-cache', { method: 'POST', signal: controller.signal })
              ]);
              clearTimeout(timeoutId);
            } finally {
              window.location.reload();
            }
          }}
          className="w-full py-3 px-4 bg-white/80 text-red-600 border border-red-100 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-red-50 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm disabled:opacity-60"
        >
          <RefreshCw size={14} className={cn(isResetting && "animate-spin")} />
          {isResetting ? "Membersihkan Cache..." : "Reset Data Lokal & Refresh"}
        </button>
        <p className="text-[8px] text-slate-400 text-center mt-2 uppercase font-bold tracking-tighter">
          Gunakan jika data terasa tidak sinkron atau ingin membersihkan cache
        </p>
      </div>
    </div>
  );
}

function StatCard({ 
  label, 
  value, 
  unit, 
  subLabel, 
  icon, 
  gradient, 
  shadow 
}: { 
  label: string; 
  value: string; 
  unit: string; 
  subLabel?: string; 
  icon: React.ReactNode; 
  gradient: string; 
  shadow: string;
}) {
  return (
    <div className={cn("p-4 rounded-[22px] text-white relative overflow-hidden bg-gradient-to-br min-h-[110px] flex flex-col justify-between", gradient, shadow)}>
      {/* Subtle diagonal soft gloss curve matching mockup */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none opacity-15"
        viewBox="0 0 200 120"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0,120 C70,85 110,45 200,20 L200,120 Z" fill="#ffffff" />
      </svg>

      <div className="relative z-10 flex justify-between items-start gap-2">
        <p className="text-[10px] font-black uppercase tracking-wider opacity-90 pt-0.5">{label}</p>
        <div className="w-9 h-9 rounded-xl bg-white/20 border border-white/25 backdrop-blur-xs flex items-center justify-center shrink-0">
          {icon}
        </div>
      </div>

      <div className="relative z-10 mt-1">
        <div className="flex items-baseline gap-1.5">
          <p className="text-[26px] sm:text-3xl font-black tracking-tight leading-none tabular-nums">{value}</p>
          <span className="text-[11px] font-bold opacity-90 uppercase">{unit}</span>
        </div>
        {subLabel && (
          <p className="text-[9.5px] font-bold opacity-85 mt-1.5 uppercase tracking-wider">{subLabel}</p>
        )}
      </div>
    </div>
  );
}
