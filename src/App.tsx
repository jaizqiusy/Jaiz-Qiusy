/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Trophy, 
  LayoutDashboard, 
  History as HistoryIcon, 
  Settings,
  Leaf,
  TrendingUp,
  DollarSign,
  Scale,
  RefreshCw,
  BarChart3,
  Package,
  Layers,
  Clock,
  Download,
  Zap
} from "lucide-react";
import { cn } from "./lib/utils";
import { 
  fetchSheetData, 
  fetchDowntimeData, 
  fetchOrderUrgentData, 
  fetchRealtimeTodayData,
  fetchGergajiData,
  DowntimeData, 
  OrderUrgentData,
  RealtimeTodayData,
  GergajiItemData
} from "./services/sheetService";

// Components
import Ranking from "./components/Ranking";
import Dashboard from "./components/Dashboard";
import History from "./components/History";
import Performance from "./components/Performance";
import Analysis from "./components/Analysis";
import Downtime from "./components/Downtime";
import OrderUrgent from "./components/OrderUrgent";
import RealtimeToday from "./components/RealtimeToday";
import RealtimeBottomBar from "./components/RealtimeBottomBar";
import GergajiBottomBar from "./components/GergajiBottomBar";
import { sendWhatsAppNotification, sendDowntimeNotification } from "./services/notificationService";
import { 
  safeGetItem, 
  safeSetItem, 
  safeRemoveItem, 
  computeDataHash, 
  cleanupLegacyStorage 
} from "./lib/safeStorage";

export type Calculation = {
  id: string;
  date: string;
  machine: string;
  line: string;
  input: number;
  utama: number;
  yield_primary: number;
  turunan: number;
  yield_secondary: number;
  lokal: number;
  output: number; // total
  yield_total: number;
  yield: number; // alias for yield_total
  target: number;
  achievement: number;
  week: number;
  month: number;
  quartal: number;
  point: number;
  utama_non_pilot_ladder: number;
  timestamp: number;
};

const TABS = ["ranking", "dashboard", "realtime", "order", "analysis", "performance", "history", "downtime"] as const;
type TabType = typeof TABS[number];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>("dashboard");
  const [history, setHistory] = useState<Calculation[]>(() => {
    try {
      const saved = safeGetItem("rendemen_history");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [downtime, setDowntime] = useState<DowntimeData[]>(() => {
    try {
      const saved = safeGetItem("rendemen_last_downtime_data");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [orderUrgent, setOrderUrgent] = useState<OrderUrgentData[]>(() => {
    try {
      const saved = safeGetItem("rendemen_last_order_data");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [realtimeData, setRealtimeData] = useState<RealtimeTodayData[]>(() => {
    try {
      const saved = safeGetItem("rendemen_last_realtime_data");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [gergajiData, setGergajiData] = useState<GergajiItemData[]>(() => {
    try {
      const saved = safeGetItem("rendemen_last_gergaji_data");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isRealtimeMinimized, setIsRealtimeMinimized] = useState(false);
  const [isGergajiMinimized, setIsGergajiMinimized] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncSuccess, setSyncSuccess] = useState<boolean>(false);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);

  const handleTabChange = (tab: TabType) => {
    setActiveTab(tab);
  };

  const handleSwipe = (direction: number) => {
    const currentIndex = TABS.indexOf(activeTab);
    const nextIndex = currentIndex + direction;
    if (nextIndex >= 0 && nextIndex < TABS.length) {
      setActiveTab(TABS[nextIndex]);
    }
  };

  const filteredHistory = history.filter(calc => {
    // Ensure both are in YYYY-MM-DD format for comparison
    const calcDate = calc.date.includes('T') ? calc.date.split('T')[0] : calc.date;
    return calcDate === selectedDate;
  });

  const selectedDateRef = useRef(selectedDate);
  useEffect(() => {
    selectedDateRef.current = selectedDate;
  }, [selectedDate]);

  const isSyncingRef = useRef(false);
  const lastSyncTimeRef = useRef<number>(0);
  const lastDataHashRef = useRef<string>(safeGetItem("rendemen_last_data_hash") || "");
  const lastDowntimeHashRef = useRef<string>(safeGetItem("rendemen_last_downtime_hash") || "");
  const lastRealtimeHashRef = useRef<string>(safeGetItem("rendemen_last_realtime_hash") || "");

  const handleSync = useCallback(async (isAutoRefresh = false) => {
    if (isSyncingRef.current) return;
    if (isAutoRefresh && Date.now() - lastSyncTimeRef.current < 15000) return;
    
    isSyncingRef.current = true;
    setIsSyncing(true);
    if (!isAutoRefresh) setSyncError(null);
    if (!isAutoRefresh) setSyncSuccess(false);

    try {
      const currentDateStr = new Date().toISOString().split('T')[0];
      const targetDateStr = selectedDate || currentDateStr;
      const forceRefresh = !isAutoRefresh;

      const [data, downtimeDataRes, orderUrgentRes, realtimeRes, gergajiRes] = await Promise.all([
        fetchSheetData(forceRefresh).catch((err) => {
          console.warn("fetchSheetData warning:", err?.message || err);
          return [];
        }),
        fetchDowntimeData(forceRefresh).catch(() => []),
        fetchOrderUrgentData(targetDateStr, forceRefresh).catch(() => []),
        fetchRealtimeTodayData(forceRefresh).catch(() => []),
        fetchGergajiData(forceRefresh).catch(() => [])
      ]);
      
      // Read previous cache states BEFORE updating storage
      const prevDataHash = lastDataHashRef.current || safeGetItem("rendemen_last_data_hash");
      const prevDowntimeStr = safeGetItem("rendemen_last_downtime_data");
      const prevDowntimeHash = lastDowntimeHashRef.current || safeGetItem("rendemen_last_downtime_hash");
      const prevRealtimeCache = safeGetItem("rendemen_last_realtime_data");
      const prevRealtimeHash = lastRealtimeHashRef.current || safeGetItem("rendemen_last_realtime_hash");

      let finalDowntime = downtimeDataRes;
      if (finalDowntime.length === 0) {
        if (prevDowntimeStr) {
          try {
            finalDowntime = JSON.parse(prevDowntimeStr);
          } catch (_) {}
        }
      } else {
        safeSetItem("rendemen_last_downtime_data", JSON.stringify(finalDowntime));
      }
      setDowntime(finalDowntime);

      let finalOrderUrgent = orderUrgentRes;
      if (finalOrderUrgent.length === 0) {
        const prevOrderStr = safeGetItem("rendemen_last_order_data");
        if (prevOrderStr) {
          try {
            finalOrderUrgent = JSON.parse(prevOrderStr);
          } catch (_) {}
        }
      } else {
        safeSetItem("rendemen_last_order_data", JSON.stringify(finalOrderUrgent));
      }
      setOrderUrgent(finalOrderUrgent);

      let finalRealtime = realtimeRes;
      if (finalRealtime.length === 0) {
        if (prevRealtimeCache) {
          try {
            finalRealtime = JSON.parse(prevRealtimeCache);
          } catch (_) {}
        }
      } else {
        safeSetItem("rendemen_last_realtime_data", JSON.stringify(finalRealtime));
      }
      setRealtimeData(finalRealtime);

      let finalGergaji = gergajiRes;
      if (finalGergaji.length === 0) {
        const prevGergajiStr = safeGetItem("rendemen_last_gergaji_data");
        if (prevGergajiStr) {
          try {
            finalGergaji = JSON.parse(prevGergajiStr);
          } catch (_) {}
        }
      } else {
        safeSetItem("rendemen_last_gergaji_data", JSON.stringify(finalGergaji));
      }
      setGergajiData(finalGergaji);
      
      if (data.length === 0) {
        // If we already have history from cache, keep it smoothly
        if (!isAutoRefresh && history.length === 0) {
          setSyncError("Tidak ada data ditemukan di Google Sheet.");
        }
        setIsSyncing(false);
        isSyncingRef.current = false;
        return;
      }

      lastSyncTimeRef.current = Date.now();

      // Compute lightweight signatures/hashes instead of saving multi-megabyte raw JSON
      const currentDataHash = computeDataHash(data);
      const currentDowntimeHash = computeDataHash(downtimeDataRes);
      const currentRealtimeHash = computeDataHash(realtimeRes);
      
      const todayDateStr = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD
      const lastDailyNotifDate = safeGetItem("rendemen_last_daily_notif_date");
      const currentHour = new Date().getHours();
      
      // Kirim notif harian otomatis jika auto refresh, waktu >= 19:00, dan belum dikirim hari ini
      const isDailyNotifDue = isAutoRefresh && currentHour >= 19 && lastDailyNotifDate !== todayDateStr;

      if (isAutoRefresh && !isDailyNotifDue && prevDataHash === currentDataHash && prevDowntimeHash === currentDowntimeHash && prevRealtimeHash === currentRealtimeHash) {
        setLastSync(new Date().toLocaleString("id-ID", { 
          day: '2-digit', 
          month: '2-digit', 
          year: 'numeric', 
          hour: '2-digit', 
          minute: '2-digit' 
        }));
        setIsSyncing(false);
        isSyncingRef.current = false;
        return; // No changes detected
      }
      
      // Save compact hashes (few bytes) and purge legacy oversized raw data
      safeSetItem("rendemen_last_data_hash", currentDataHash);
      safeSetItem("rendemen_last_downtime_hash", currentDowntimeHash);
      safeSetItem("rendemen_last_realtime_hash", currentRealtimeHash);
      lastDataHashRef.current = currentDataHash;
      lastDowntimeHashRef.current = currentDowntimeHash;
      lastRealtimeHashRef.current = currentRealtimeHash;
      safeRemoveItem("rendemen_last_raw_data");

      const mappedHistory: Calculation[] = data.map(item => ({
        id: `sheet-${item.tanggal}-${item.mesin}-${item.input}-${item.output}`,
        date: item.tanggal || new Date().toISOString(),
        machine: item.mesin,
        line: item.line,
        input: item.input,
        utama: item.utama,
        yield_primary: item.yield_primary,
        turunan: item.turunan,
        yield_secondary: item.yield_secondary,
        lokal: item.lokal,
        output: item.output,
        yield_total: item.yield_total,
        yield: item.yield_total,
        target: item.target,
        achievement: item.achievement,
        week: item.week,
        month: item.month,
        quartal: item.quartal,
        point: item.point,
        utama_non_pilot_ladder: item.utama_non_pilot_ladder || 0,
        timestamp: new Date(item.tanggal).getTime() || Date.now()
      }));
      
      setHistory(prev => {
        const manualEntries = prev.filter(p => !p.id.startsWith('sheet-'));
        const merged = [...mappedHistory, ...manualEntries].sort((a, b) => b.timestamp - a.timestamp);
        
        if (merged.length > 0) {
          // Cari tanggal terakhir yang memiliki data aktif (output > 0 atau input > 0)
          const latestActive = merged.find(item => item.output > 0 || item.input > 0);
          const latestDate = latestActive 
            ? (latestActive.date.includes('T') ? latestActive.date.split('T')[0] : latestActive.date)
            : (merged[0].date.includes('T') ? merged[0].date.split('T')[0] : merged[0].date);

          const currentHasActiveData = merged.some(item => 
            (item.date.includes('T') ? item.date.split('T')[0] : item.date) === selectedDateRef.current &&
            (item.output > 0 || item.input > 0)
          );

          if (!currentHasActiveData) {
            setSelectedDate(latestDate);
          }
        }
        
        return merged;
      });

      if (!isAutoRefresh) setSyncSuccess(true);
      
      if (isAutoRefresh) {
        if (isDailyNotifDue) {
          sendWhatsAppNotification(mappedHistory).catch(e => console.error("WA Notify Error:", e));
          sendDowntimeNotification(downtimeDataRes).catch(e => console.error("WA Downtime Notify Error:", e));
          safeSetItem("rendemen_last_daily_notif_date", todayDateStr);
        } else if (currentHour >= 19) {
          // Jika ada perubahan data dan waktu sudah >= 19:00, kirim notifikasi otomatis
          if (prevDataHash !== currentDataHash && prevDataHash !== "") {
            sendWhatsAppNotification(mappedHistory).catch(e => console.error("WA Notify Error:", e));
          }
          if (prevDowntimeHash !== currentDowntimeHash && prevDowntimeHash !== "") {
            sendDowntimeNotification(downtimeDataRes).catch(e => console.error("WA Downtime Notify Error:", e));
          }
        }
      } else {
        // Manual Sync (selalu kirim notifikasi)
        sendWhatsAppNotification(mappedHistory).catch(e => console.error("WA Notify Error:", e));
        sendDowntimeNotification(downtimeDataRes).catch(e => console.error("WA Downtime Notify Error:", e));
        
        if (currentHour >= 19) {
          safeSetItem("rendemen_last_daily_notif_date", todayDateStr);
        }
      }
      
      setLastSync(new Date().toLocaleString("id-ID", { 
        day: '2-digit', 
        month: '2-digit', 
        year: 'numeric', 
        hour: '2-digit', 
        minute: '2-digit' 
      }));
      
      if (!isAutoRefresh) {
        setTimeout(() => setSyncSuccess(false), 3000);
      }
    } catch (err: any) {
      console.error("Sync Error:", err?.message || err);
      if (!isAutoRefresh) {
        let message = err?.message || "Gagal sinkronisasi data.";
        if (message === "Failed to fetch") {
          message = "Gagal terhubung ke Google Sheets. Pastikan Sheet sudah di-share (Anyone with the link can view) dan koneksi internet stabil.";
        }
        setSyncError(message);
      }
    } finally {
      setIsSyncing(false);
      isSyncingRef.current = false;
    }
  }, []);

  // Automatic Sync & Polling (Interval 45s + Window Focus + Tab Visibility + Online event)
  useEffect(() => {
    // Initial fetch on mount
    handleSync(true);
    
    // Polling interval every 45 seconds to avoid Google Sheets rate limiting
    const interval = setInterval(() => {
      handleSync(true);
    }, 45000);

    // Auto-refresh when user returns to window/tab
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        handleSync(true);
      }
    };

    const handleFocus = () => {
      handleSync(true);
    };

    const handleOnline = () => {
      handleSync(true);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("online", handleOnline);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("online", handleOnline);
    };
  }, [handleSync]);

  const [lastSync, setLastSync] = useState<string | null>(null);

  // Load history from localStorage on mount & clean up legacy bloated keys
  useEffect(() => {
    cleanupLegacyStorage();
    const saved = safeGetItem("rendemen_history");
    const savedSync = safeGetItem("rendemen_last_sync");
    if (saved) {
      try {
        setHistory(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse history", e);
      }
    }
    if (savedSync) setLastSync(savedSync);
  }, []);

  // Save history to localStorage safely whenever it changes
  useEffect(() => {
    try {
      // Keep offline cache compact (< 300KB) by saving manual entries and active records
      const offlineHistory = history
        .filter(item => !item.id.startsWith("sheet-") || item.output > 0 || item.input > 0)
        .slice(0, 400);
      safeSetItem("rendemen_history", JSON.stringify(offlineHistory));
    } catch (e) {
      console.warn("Storage quota handling for rendemen_history", e);
    }
  }, [history]);

  useEffect(() => {
    if (lastSync) safeSetItem("rendemen_last_sync", lastSync);
  }, [lastSync]);

  const addCalculation = (calc: Omit<Calculation, "id" | "date" | "timestamp">) => {
    const newCalc: Calculation = {
      ...calc,
      id: Math.random().toString(36).substr(2, 9),
      date: new Date().toISOString(),
      timestamp: Date.now(),
    };
    const updatedHistory = [newCalc, ...history];
    setHistory(updatedHistory);
    // WhatsApp Notification for manual entry
    sendWhatsAppNotification([newCalc]).catch(e => console.error("WA Notify Error:", e));
  };

  const deleteCalculation = (id: string) => {
    setHistory(history.filter(c => c.id !== id));
  };

  return (
    <div className="h-[100dvh] w-full bg-[#F4F7FE] text-[#1a1a1a] font-sans flex flex-col max-w-md mx-auto shadow-2xl relative overflow-hidden">
      {/* Header - Purple Gradient */}
      <header className={cn(
        "text-white relative shrink-0 shadow-[0_4px_20px_rgba(0,0,0,0.1)] transition-colors duration-300",
        activeTab === "ranking"
          ? "bg-[#0C1524] px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 z-20"
          : activeTab === "realtime"
          ? "bg-[#0C1524] px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 z-20 border-b border-emerald-900/30"
          : activeTab === "analysis" || activeTab === "order"
          ? "bg-gradient-to-b from-[#311B92] to-[#512DA8] px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 rounded-b-2xl z-20" 
          : "bg-gradient-to-b from-[#311B92] to-[#512DA8] px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-12 z-0"
      )}>
        {activeTab === "analysis" ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="bg-white/10 p-1 rounded-lg backdrop-blur-sm border border-white/20">
                <BarChart3 size={16} className="text-white" />
              </div>
              <div>
                <h1 className="text-xs font-black tracking-tight uppercase leading-none">RENDEMENKU</h1>
                <p className="text-[9px] font-bold text-indigo-300 uppercase tracking-widest mt-0.5 whitespace-nowrap">Review Harian</p>
              </div>
            </div>
            
            <div className="bg-white/10 px-2.5 py-1 rounded-lg border border-white/10 flex items-center justify-center backdrop-blur-sm">
              <span className="text-[10px] font-black text-white uppercase tracking-wider">
                {new Date(selectedDate).toLocaleDateString("id-ID", { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase()}
              </span>
            </div>

            <button 
              onClick={() => handleSync(false)}
              disabled={isSyncing}
              className={cn(
                "p-1.5 text-white/70 hover:text-white transition-all rounded-full hover:bg-white/10 flex items-center justify-center",
                isSyncing && "animate-spin text-white"
              )}
            >
              <RefreshCw size={14} />
            </button>
          </div>
        ) : activeTab === "order" ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="bg-white/10 p-1 rounded-lg backdrop-blur-sm border border-white/20">
                <Package size={16} className="text-white" />
              </div>
              <div>
                <h1 className="text-xs font-black tracking-tight uppercase leading-none">RENDEMENKU</h1>
                <p className="text-[9px] font-bold text-indigo-300 uppercase tracking-widest mt-0.5 whitespace-nowrap">Order Urgent</p>
              </div>
            </div>
            
            <div className="bg-white/10 px-2.5 py-1 rounded-lg border border-white/10 flex items-center justify-center backdrop-blur-sm">
              <span className="text-[10px] font-black text-white uppercase tracking-wider">
                {orderUrgent.length > 0 && orderUrgent[0].todayLabel
                  ? orderUrgent[0].todayLabel.toUpperCase()
                  : new Date(selectedDate).toLocaleDateString("id-ID", { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase()}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button 
                onClick={() => window.dispatchEvent(new CustomEvent('download-order-jpg'))}
                className="p-1.5 text-white/80 hover:text-white transition-all rounded-full hover:bg-white/10 flex items-center justify-center active:scale-95"
                title="Download JPG Data Terkini"
              >
                <Download size={14} />
              </button>
              <button 
                onClick={() => handleSync(false)}
                disabled={isSyncing}
                className={cn(
                  "p-1.5 text-white/70 hover:text-white transition-all rounded-full hover:bg-white/10 flex items-center justify-center",
                  isSyncing && "animate-spin text-white"
                )}
                title="Sinkronisasi Data"
              >
                <RefreshCw size={14} />
              </button>
            </div>
          </div>
        ) : activeTab === "realtime" ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="bg-emerald-500/20 p-1.5 rounded-lg border border-emerald-500/30">
                <Zap size={16} className="text-emerald-400 fill-emerald-400" />
              </div>
              <div>
                <h1 className="text-xs font-black tracking-tight uppercase leading-none text-white">RENDEMENKU</h1>
                <p className="text-[9px] font-bold text-emerald-400 uppercase tracking-widest mt-0.5 whitespace-nowrap">Realtime Setengah Hari</p>
              </div>
            </div>
            
            <div className="bg-white/10 px-2.5 py-1 rounded-lg border border-white/10 flex items-center justify-center backdrop-blur-sm">
              <span className="text-[10px] font-black text-emerald-300 uppercase tracking-wider">
                {realtimeData.length > 0 && realtimeData[0].tanggal ? realtimeData[0].tanggal : "Hari Ini"}
              </span>
            </div>

            <button 
              onClick={() => handleSync(false)}
              disabled={isSyncing}
              className={cn(
                "p-1.5 text-white/70 hover:text-white transition-all rounded-full hover:bg-white/10 flex items-center justify-center",
                isSyncing && "animate-spin text-white"
              )}
              title="Perbarui Data Realtime"
            >
              <RefreshCw size={14} />
            </button>
          </div>
        ) : activeTab === "ranking" ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="bg-amber-500/10 p-1.5 rounded-lg border border-amber-500/20">
                <Trophy size={16} className="text-amber-500" />
              </div>
              <div>
                <h1 className="text-[14px] font-black tracking-wide text-white">Leaderboard Operator</h1>
              </div>
            </div>
            <div className="bg-indigo-950/50 px-2 py-1 rounded-md border border-indigo-900/50">
              <span className="text-[9px] font-bold text-indigo-300 uppercase tracking-wider">
                {new Date().toLocaleDateString("id-ID", { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase()}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="flex items-center gap-3">
              <div className="bg-white p-1.5 rounded-lg shadow-lg">
                <div className="w-8 h-8 bg-white flex items-center justify-center">
                  <div className="flex items-end gap-0.5 h-full w-full p-1">
                    <div className="w-1/3 bg-green-500 h-[40%]" />
                    <div className="w-1/3 bg-blue-500 h-[80%]" />
                    <div className="w-1/3 bg-yellow-500 h-[60%]" />
                  </div>
                </div>
              </div>
              <h1 className="text-2xl font-black tracking-tight uppercase">RENDEMENKU</h1>
            </div>
            
            <div className="flex items-center gap-4">
              {/* Container Icon - Left of Slogan */}
              <div className="flex flex-col items-center">
                <div className="bg-white/20 p-0.5 rounded-lg backdrop-blur-sm border border-white/10 overflow-hidden">
                  <img 
                    src="https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?q=80&w=100&auto=format&fit=crop" 
                    alt="Container"
                    className="w-6 h-6 object-cover rounded-md"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <span className="text-[7px] font-black mt-0.5">20 CONT</span>
              </div>

              <p className="text-[10px] font-bold leading-tight opacity-90 max-w-[200px] uppercase tracking-wider">
                TARGET JELAS • UKURAN PASTI • HASIL NYATA
              </p>

              {/* Wood Pile Icon - Right of Slogan */}
              <div className="flex flex-col items-center">
                <div className="bg-white/20 p-0.5 rounded-lg backdrop-blur-sm border border-white/10 overflow-hidden">
                  <img 
                    src="https://images.unsplash.com/photo-1516467508483-a7212febe31a?q=80&w=100&auto=format&fit=crop" 
                    alt="Wood"
                    className="w-6 h-6 object-cover rounded-md"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <span className="text-[7px] font-black mt-0.5">765 M3</span>
              </div>
            </div>

            <div className="absolute top-6 right-4 flex items-center gap-3">
              {lastSync && (
                <div className="hidden sm:flex flex-col items-end">
                  <span className="text-[8px] font-bold opacity-60 uppercase tracking-tighter">Terakhir Sinkron</span>
                  <span className="text-[9px] font-black">{lastSync}</span>
                </div>
              )}
              <button 
                onClick={() => handleSync(false)}
                disabled={isSyncing}
                className={cn(
                  "p-2 text-white/70 hover:text-white transition-all rounded-full hover:bg-white/10 flex items-center gap-2",
                  isSyncing && "animate-spin text-white"
                )}
              >
                <RefreshCw size={20} />
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className={cn(
        "flex-1 relative z-10 flex flex-col min-h-0",
        activeTab === "analysis" || activeTab === "order"
          ? "pt-2 pb-[max(5rem,calc(env(safe-area-inset-bottom)+4.2rem))] px-2 mt-0 h-full overflow-hidden" 
          : activeTab === "ranking"
          ? "pt-0 pb-[max(5rem,calc(env(safe-area-inset-bottom)+4.2rem))] px-0 mt-0 h-full overflow-hidden bg-[#0C1524]"
          : activeTab === "realtime"
          ? "pt-0 pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+4.5rem))] px-0 mt-0 h-full overflow-y-auto bg-[#0C1524]"
          : "overflow-y-auto pb-32 px-4 -mt-6"
      )}>
        {syncError && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-4 p-3 bg-red-50 border border-red-100 rounded-xl text-red-600 text-xs font-medium flex items-center justify-between"
          >
            <span>⚠️ {syncError}</span>
            <button onClick={() => setSyncError(null)} className="font-bold">X</button>
          </motion.div>
        )}

        {syncSuccess && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mb-4 p-3 bg-green-50 border border-green-100 rounded-xl text-green-600 text-xs font-medium flex items-center justify-between"
          >
            <span>✅ Sinkronisasi berhasil! Data diperbarui.</span>
            <button onClick={() => setSyncSuccess(false)} className="font-bold">X</button>
          </motion.div>
        )}
        
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.2 }}
          drag={activeTab === "realtime" || activeTab === "order" || activeTab === "analysis" ? false : "x"}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.2}
          onDragEnd={(_, info) => {
            if (activeTab === "realtime" || activeTab === "order" || activeTab === "analysis") return;
            if (info.offset.x > 100) handleSwipe(-1);
            else if (info.offset.x < -100) handleSwipe(1);
          }}
          className="min-h-full"
        >
          {activeTab === "ranking" && <Ranking history={history} />}
          {activeTab === "dashboard" && (
            <Dashboard 
              history={history} 
              filteredHistory={filteredHistory}
              selectedDate={selectedDate}
              onDateChange={setSelectedDate}
            />
          )}
          {activeTab === "realtime" && (
            <RealtimeToday 
              data={realtimeData}
              onRefresh={() => handleSync(false)}
              isSyncing={isSyncing}
              lastSync={lastSync}
            />
          )}
          {activeTab === "history" && <History history={history} selectedDate={selectedDate} onDelete={deleteCalculation} />}
          {activeTab === "performance" && <Performance history={history} selectedDate={selectedDate} />}
          {activeTab === "analysis" && <Analysis history={history} selectedDate={selectedDate} />}
          {activeTab === "downtime" && <Downtime downtimeList={downtime} selectedDate={selectedDate} />}
          {activeTab === "order" && <OrderUrgent orderList={orderUrgent} selectedDate={selectedDate} lastSync={lastSync} />}
        </motion.div>
      </main>

      {/* Realtime Bottom Bar (Floating sticky bar across other tabs) */}
      <RealtimeBottomBar 
        data={realtimeData}
        onOpenRealtime={() => handleTabChange("realtime")}
        isVisible={activeTab !== "realtime" && activeTab !== "analysis" && activeTab !== "order"}
        isMinimized={isRealtimeMinimized}
        onToggleMinimize={setIsRealtimeMinimized}
        bottomClass="bottom-[3.8rem]"
      />

      {/* Ganti Gergaji Bottom Bar (Sheet "Gergaji Desember") */}
      <GergajiBottomBar 
        data={gergajiData}
        selectedDate={selectedDate}
        isVisible={true}
        isMinimized={isGergajiMinimized}
        onToggleMinimize={setIsGergajiMinimized}
        minimizedPosition="left"
        bottomClass={
          (activeTab !== "realtime" && activeTab !== "analysis" && activeTab !== "order" && realtimeData.length > 0 && !isRealtimeMinimized)
            ? "bottom-[7.6rem]"
            : "bottom-[3.8rem]"
        }
      />

      {/* Bottom Navigation */}
      <nav className="absolute bottom-0 left-0 right-0 w-full bg-white/90 backdrop-blur-md border-t border-gray-100 grid grid-cols-8 items-center z-20 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1 px-0.5 text-center">
        <NavButton 
          active={activeTab === "ranking"} 
          onClick={() => handleTabChange("ranking")}
          icon={<Trophy size={16} className="sm:w-5 sm:h-5 mx-auto" />}
          label="Ranking"
        />
        <NavButton 
          active={activeTab === "dashboard"} 
          onClick={() => handleTabChange("dashboard")}
          icon={<LayoutDashboard size={16} className="sm:w-5 sm:h-5 mx-auto" />}
          label="Beranda"
        />
        <NavButton 
          active={activeTab === "realtime"} 
          onClick={() => handleTabChange("realtime")}
          icon={
            <div className="relative inline-block">
              <Zap size={16} className={cn("sm:w-5 sm:h-5 mx-auto transition-transform", activeTab === "realtime" ? "fill-emerald-600 text-emerald-600 scale-110" : "text-amber-500 fill-amber-500/50")} />
              <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-emerald-500" />
            </div>
          }
          label="Realtime"
        />
        <NavButton 
          active={activeTab === "order"} 
          onClick={() => handleTabChange("order")}
          icon={<Package size={16} className="sm:w-5 sm:h-5 mx-auto" />}
          label="Order"
        />
        <NavButton 
          active={activeTab === "analysis"} 
          onClick={() => handleTabChange("analysis")}
          icon={<BarChart3 size={16} className="sm:w-5 sm:h-5 mx-auto" />}
          label="Review"
        />
        <NavButton 
          active={activeTab === "performance"} 
          onClick={() => handleTabChange("performance")}
          icon={<TrendingUp size={16} className="sm:w-5 sm:h-5 mx-auto" />}
          label="Performa"
        />
        <NavButton 
          active={activeTab === "history"} 
          onClick={() => handleTabChange("history")}
          icon={<HistoryIcon size={16} className="sm:w-5 sm:h-5 mx-auto" />}
          label="Rekap"
        />
        <NavButton 
          active={activeTab === "downtime"} 
          onClick={() => handleTabChange("downtime")}
          icon={<Clock size={16} className="sm:w-5 sm:h-5 mx-auto" />}
          label="Downtime"
        />
      </nav>
    </div>
  );
}

function NavButton({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "relative flex flex-col items-center justify-center gap-1 pb-1.5 pt-2 w-full min-w-0 transition-all duration-300 z-10",
        active ? "text-green-600" : "text-gray-400 hover:text-gray-600"
      )}
    >
      {active && (
        <motion.div 
          layoutId="nav-pill"
          className="absolute inset-x-1 inset-y-0.5 bg-green-50 rounded-xl -z-10"
          transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
        />
      )}
      <div className="p-0.5">
        {icon}
      </div>
      <span className="text-[7.5px] sm:text-[9px] font-black uppercase tracking-wider truncate max-w-full px-0.5 text-center">{label}</span>
    </button>
  );
}
