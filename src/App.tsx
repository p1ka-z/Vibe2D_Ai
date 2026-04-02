import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  TrendingUp, 
  History as HistoryIcon, 
  Sparkles, 
  RefreshCw, 
  Calendar,
  Clock,
  ChevronRight,
  Info,
  LogIn,
  LogOut,
  User as UserIcon,
  Trash2
} from 'lucide-react';
import { format } from 'date-fns';
import { getAIPredictions, getDailyOverallPrediction, TwoDResult } from './services/geminiService';
import { Analytics } from './components/Analytics';
import { auth, db, signIn, logout, handleFirestoreError, OperationType } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, onSnapshot, query, orderBy, addDoc, deleteDoc, doc, serverTimestamp, where, limit, setDoc } from 'firebase/firestore';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [history, setHistory] = useState<TwoDResult[]>([]);
  const [liveData, setLiveData] = useState<TwoDResult | null>(null);
  const [predictionHistory, setPredictionHistory] = useState<any[]>([]);
  const [dailyPrediction, setDailyPrediction] = useState<any>(null);
  const [predictions, setPredictions] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [dailyLoading, setDailyLoading] = useState(false);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'live' | 'history' | 'ai' | 'analytics'>('live');
  const [isEditing, setIsEditing] = useState(false);
  const [stats, setStats] = useState({ hot: '--', cold: '--', trend: '--' });
  const [editData, setEditData] = useState<TwoDResult>({ 
    date: format(new Date(), 'yyyy-MM-dd'), 
    s1100: '', 
    s1201: '', 
    s1500: '', 
    s1630: '' 
  });

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  // Firestore Listener for History
  useEffect(() => {
    const q = query(collection(db, 'results'), orderBy('date', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const results = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as (TwoDResult & { id: string })[];
      setHistory(results);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'results');
    });
    return () => unsubscribe();
  }, []);

  // Firestore Listener for AI Predictions
  useEffect(() => {
    const q = query(collection(db, 'predictions'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const results = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setPredictionHistory(results);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'predictions');
    });
    return () => unsubscribe();
  }, []);

  // Firestore Listener for Daily Predictions
  useEffect(() => {
    const today = format(new Date(), 'yyyy-MM-dd');
    const unsubscribe = onSnapshot(doc(db, 'daily_predictions', today), (snapshot) => {
      if (snapshot.exists()) {
        setDailyPrediction(snapshot.data());
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'daily_predictions');
    });
    return () => unsubscribe();
  }, []);

  const fetchLiveData = async (retries = 3) => {
    setLiveLoading(true);
    setLiveError(null);
    try {
      const response = await fetch('/api/2d/live');
      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || `Server error: ${response.status}`);
      }
      const data = await response.json();
      
      if (data && data.live) {
        const results = data.result || [];
        const findResult = (time: string) => {
          const r = results.find((r: any) => r.open_time === time);
          return (r && r.twod && r.twod !== '--') ? r.twod : '--';
        };
        
        const newLive = {
          date: data.live.date || format(new Date(), 'yyyy-MM-dd'),
          s1100: findResult("11:00:00"),
          s1201: findResult("12:01:00"),
          s1500: findResult("15:00:00"),
          s1630: findResult("16:30:00"),
          liveTwod: data.live.twod || '--' // Keep the "random" live number separate
        };
        
        setLiveData(newLive);
      }
      setLiveLoading(false);
    } catch (error: any) {
      console.error("Failed to fetch live data:", error);
      if (retries > 0) {
        console.log(`Retrying fetch... (${3 - retries + 1})`);
        setTimeout(() => fetchLiveData(retries - 1), 2000);
      } else {
        setLiveError(error.message === "Failed to fetch" ? "Network error. Please check your connection." : error.message);
        setLiveLoading(false); // Clear loading on final error
      }
    }
  };

  useEffect(() => {
    fetchLiveData();
    const interval = setInterval(fetchLiveData, 60000);
    return () => clearInterval(interval);
  }, []);

  const calculateStats = (data: TwoDResult[]) => {
    if (data.length === 0) return;
    
    const today = format(new Date(), 'yyyy-MM-dd');
    const historicalData = data.filter(row => row.date !== today);
    
    if (historicalData.length === 0) return;

    const allNumbers: string[] = [];
    // Use last 30 days of historical data for better insights
    historicalData.slice(0, 30).forEach(row => {
      [row.s1100, row.s1201, row.s1500, row.s1630].forEach(n => {
        if (n && n !== '--') allNumbers.push(n);
      });
    });

    if (allNumbers.length === 0) return;

    const counts: Record<string, number> = {};
    allNumbers.forEach(n => counts[n] = (counts[n] || 0) + 1);

    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const hot = sorted[0]?.[0] || '--';
    const cold = sorted[sorted.length - 1]?.[0] || '--';

    const evenCount = allNumbers.filter(n => parseInt(n) % 2 === 0).length;
    const oddCount = allNumbers.length - evenCount;
    const trend = evenCount > oddCount ? 'Even' : (oddCount > evenCount ? 'Odd' : 'Mixed');

    setStats({ hot, cold, trend });
  };

  useEffect(() => {
    calculateStats(history);
  }, [history]);

  const handleDailyPredict = async () => {
    if (history.length === 0 || !user) return;
    setDailyLoading(true);
    const daily = await getDailyOverallPrediction(history, predictionHistory);
    if (daily) {
      try {
        const today = format(new Date(), 'yyyy-MM-dd');
        await setDoc(doc(db, 'daily_predictions', today), {
          ...daily,
          authorUid: user.uid,
          createdAt: serverTimestamp(),
          date: today
        });
        setDailyPrediction(daily);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, 'daily_predictions');
      }
    }
    setDailyLoading(false);
  };

  const handlePredict = async () => {
    if (history.length === 0) return;
    setLoading(true);
    setAiError(null);
    
    // Auto-generate daily prediction if it doesn't exist
    if (!dailyPrediction && user) {
      await handleDailyPredict();
    }

    const result = await getAIPredictions(history, predictionHistory);
    if (result) {
      setPredictions(result);
      setActiveTab('ai');
      
      // Save prediction to Firestore if user is logged in
      if (user) {
        try {
          await addDoc(collection(db, 'predictions'), {
            ...result,
            authorUid: user.uid,
            createdAt: serverTimestamp(),
            date: format(new Date(), 'yyyy-MM-dd')
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, 'predictions');
        }
      }
    } else {
      setAiError("AI ခန့်မှန်းချက် ရယူရာတွင် အမှားအယွင်းရှိနေပါသည်။ ခဏနေမှ ပြန်ကြိုးစားကြည့်ပါ သို့မဟုတ် သင့်ဒေသတွင် ဝန်ဆောင်မှုမရရှိနိုင်ခြင်း ဖြစ်နိုင်ပါသည်။");
    }
    setLoading(false);
  };

  const addHistory = async () => {
    if (!user) {
      alert("ဂဏန်းများ သိမ်းဆည်းရန် Login အရင်ဝင်ပေးပါခင်ဗျာ။");
      return;
    }
    if (editData.s1100 || editData.s1201 || editData.s1500 || editData.s1630) {
      try {
        await addDoc(collection(db, 'results'), {
          ...editData,
          authorUid: user.uid,
          createdAt: serverTimestamp()
        });
        setEditData({ 
          date: format(new Date(), 'yyyy-MM-dd'), 
          s1100: '', 
          s1201: '', 
          s1500: '', 
          s1630: '' 
        });
        setIsEditing(false);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, 'results');
      }
    }
  };

  const removeHistory = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'results', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `results/${id}`);
    }
  };

  const handleSignIn = async () => {
    try {
      await signIn();
    } catch (error: any) {
      if (error.code === 'auth/popup-closed-by-user') {
        // Silently handle or log
        console.log("Sign-in popup closed by user");
      } else {
        console.error("Sign-in error:", error);
      }
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-[#1e293b] p-4 md:p-8 max-w-2xl mx-auto">
      {/* Header */}
      <header className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tighter text-[#10b981]">
            VIBE2D AI
          </h1>
          <div className="flex items-center gap-2 mt-1">
            <p className="text-xs text-slate-400 uppercase tracking-widest">
              Smart Pattern Analysis
            </p>
            {user && (
              <span className="text-[10px] bg-emerald-100 text-emerald-600 px-2 py-0.5 rounded-full font-bold">PRO</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          {user ? (
            <div className="flex items-center gap-2">
              <img src={user.photoURL || ''} className="w-8 h-8 rounded-full border-2 border-emerald-500" alt="user" />
              <button onClick={handleLogout} className="p-2 text-slate-400 hover:text-red-500 transition-colors">
                <LogOut size={20} />
              </button>
            </div>
          ) : (
            <button onClick={handleSignIn} className="flex items-center gap-2 bg-white px-4 py-2 rounded-full glass-card text-xs font-bold text-slate-600 hover:bg-slate-50 transition-all">
              <LogIn size={16} />
              LOGIN
            </button>
          )}
          <button 
            onClick={() => fetchLiveData()}
            disabled={liveLoading}
            className="p-2 rounded-full glass-card hover:bg-white transition-colors disabled:opacity-50"
          >
            <RefreshCw size={20} className={`text-slate-400 ${liveLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="flex gap-2 mb-8 p-1 glass-card rounded-full overflow-x-auto bg-white/50 no-scrollbar">
        {(['live', 'ai', 'history', 'analytics'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 py-2 px-4 rounded-full text-[10px] font-bold whitespace-nowrap transition-all duration-300 ${
              activeTab === tab 
                ? 'bg-[#10b981] text-white shadow-lg shadow-emerald-200' 
                : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            {tab.toUpperCase()}
          </button>
        ))}
      </nav>

      <main>
        <AnimatePresence mode="wait">
          {activeTab === 'live' && (
            <motion.div
              key="live"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              {liveError && (
                <div className="bg-red-50 border border-red-100 text-red-600 p-4 rounded-2xl text-xs flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Info size={16} />
                    <span>{liveError}</span>
                  </div>
                  <button 
                    onClick={() => fetchLiveData()} 
                    className="bg-red-600 text-white px-3 py-1 rounded-full font-bold hover:bg-red-700 transition-colors"
                  >
                    RETRY
                  </button>
                </div>
              )}

              {/* Current Live Card */}
              <div className="glass-card p-8 text-center relative overflow-hidden group bg-white">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[#10b981] to-transparent opacity-30" />
                <div className="flex justify-between items-center mb-6">
                  <span className="text-xs font-bold text-[#10b981] bg-emerald-50 px-3 py-1 rounded-full">LIVE NOW</span>
                  <span className="text-xs text-slate-400">{format(new Date(), 'PPP')}</span>
                </div>
                
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="space-y-1">
                    <p className="text-[10px] text-slate-400 uppercase tracking-widest">11:00 AM</p>
                    <p className="text-3xl font-black tracking-tighter text-slate-800">{liveData?.s1100 || '--'}</p>
                  </div>
                  <div className="space-y-1 border-l border-slate-100">
                    <p className="text-[10px] text-slate-400 uppercase tracking-widest">12:01 PM</p>
                    <p className="text-3xl font-black tracking-tighter text-[#10b981]">
                      {liveData?.s1201 !== '--' ? liveData?.s1201 : (liveData?.liveTwod || '--')}
                    </p>
                    {liveData?.s1201 === '--' && liveData?.liveTwod !== '--' && (
                      <p className="text-[8px] text-emerald-500 font-bold animate-pulse">LIVE</p>
                    )}
                  </div>
                  <div className="space-y-1 border-l border-slate-100">
                    <p className="text-[10px] text-slate-400 uppercase tracking-widest">03:00 PM</p>
                    <p className="text-3xl font-black tracking-tighter text-slate-800">{liveData?.s1500 || '--'}</p>
                  </div>
                  <div className="space-y-1 border-l border-slate-100">
                    <p className="text-[10px] text-slate-400 uppercase tracking-widest">04:30 PM</p>
                    <p className="text-3xl font-black tracking-tighter text-slate-800">{liveData?.s1630 || '--'}</p>
                  </div>
                </div>

                <button 
                  onClick={handlePredict}
                  disabled={loading || history.length === 0}
                  className="mt-8 w-full py-4 rounded-2xl bg-[#1e293b] text-white font-bold flex items-center justify-center gap-2 hover:bg-slate-800 active:scale-[0.98] transition-all disabled:opacity-50 shadow-xl shadow-slate-200"
                >
                  {loading ? (
                    <RefreshCw className="animate-spin" />
                  ) : (
                    <>
                      <Sparkles size={20} />
                      AI ခန့်မှန်းချက် ရယူမယ်
                    </>
                  )}
                </button>
              </div>

                      <div className="grid grid-cols-3 gap-4">
                        {[
                          { label: 'Daily Hot', value: stats.hot, color: 'text-orange-500', bg: 'bg-orange-50' },
                          { label: 'Daily Cold', value: stats.cold, color: 'text-blue-500', bg: 'bg-blue-50' },
                          { label: 'Daily Trend', value: stats.trend, color: 'text-purple-500', bg: 'bg-purple-50' },
                        ].map((stat, i) => (
                          <div key={i} className={`glass-card p-4 text-center ${stat.bg} border-none`}>
                            <p className="text-[10px] uppercase font-bold text-slate-400 mb-1">{stat.label}</p>
                            <p className={`text-xl font-black ${stat.color}`}>{stat.value}</p>
                          </div>
                        ))}
                      </div>
                      <p className="text-[9px] text-center text-slate-400 font-medium">
                        * Insights are calculated based on historical data until yesterday.
                      </p>
            </motion.div>
          )}

          {activeTab === 'ai' && (
            <motion.div
              key="ai"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.05 }}
              className="space-y-6"
            >
              {aiError && (
                <div className="bg-red-50 border border-red-100 text-red-600 p-4 rounded-2xl text-xs flex items-center gap-2">
                  <Info size={16} />
                  <span>{aiError}</span>
                </div>
              )}
              {dailyPrediction && (
                <div className="glass-card p-6 border-emerald-500 bg-emerald-50/30">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <Sparkles size={20} className="text-emerald-600" />
                      <h3 className="text-sm font-bold uppercase tracking-widest text-emerald-600">Daily Overall Forecast (တစ်နေ့လုံးစာ)</h3>
                    </div>
                    {user && (
                      <button 
                        onClick={handleDailyPredict}
                        disabled={dailyLoading}
                        className="text-[10px] bg-emerald-100 text-emerald-600 hover:bg-emerald-200 px-2 py-1 rounded-full font-bold transition-colors disabled:opacity-50"
                      >
                        {dailyLoading ? 'SYNCING...' : 'RE-GENERATE'}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-5 gap-2 mb-4">
                    {dailyPrediction.predictions.map((pred: any, i: number) => (
                      <div key={i} className="text-center p-2 bg-white rounded-xl shadow-sm border border-emerald-100">
                        <p className="text-lg font-black text-emerald-700">{pred.number}</p>
                        <p className="text-[8px] text-emerald-400 font-bold">{pred.probability}%</p>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-slate-500 italic leading-relaxed">
                    "{dailyPrediction.analysis}"
                  </p>
                </div>
              )}

              {!predictions ? (
                <div className="glass-card p-12 text-center space-y-4 bg-white">
                  <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center mx-auto animate-pulse">
                    <Sparkles className="text-[#10b981]" size={32} />
                  </div>
                  <h3 className="text-xl font-bold text-slate-800">AI Analysis Required</h3>
                  <p className="text-slate-400 text-sm">Pattern တွေကို စစ်ဆေးဖို့ ခလုတ်ကို နှိပ်ပေးပါ။</p>
                  <button 
                    onClick={handlePredict}
                    className="px-8 py-3 rounded-full bg-[#10b981] text-white font-bold shadow-lg shadow-emerald-100"
                  >
                    Start AI Analysis
                  </button>
                </div>
              ) : (
                <>
                  <div className="glass-card p-6 bg-emerald-50/50 border-emerald-100">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <TrendingUp size={16} className="text-[#10b981]" />
                        <h3 className="text-sm font-bold uppercase tracking-widest text-[#10b981]">AI Trend Analysis</h3>
                      </div>
                      {predictionHistory.length > 0 && (
                        <div className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-1 rounded-full">
                          ACCURACY TRACKING ACTIVE
                        </div>
                      )}
                    </div>
                    <p className="text-sm leading-relaxed text-slate-600 italic">
                      "{predictions.analysis}"
                    </p>
                    <div className="mt-4 pt-4 border-t border-emerald-100 flex items-center justify-between">
                      <div className="flex items-center gap-2 text-[10px] text-emerald-600 font-bold">
                        <Info size={12} />
                        <span>Target: {predictions.targetSession}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-medium">
                        Based on {history.length} records
                      </div>
                    </div>
                  </div>

                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-2">Top 5 Predictions</h3>
                  <div className="space-y-3">
                    {predictions.predictions.map((pred: any, i: number) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.1 }}
                        className="glass-card p-4 flex items-center justify-between group hover:border-emerald-200 bg-white transition-all"
                      >
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-xl bg-slate-50 flex items-center justify-center text-2xl font-black group-hover:text-[#10b981] text-slate-700 transition-colors">
                            {pred.number}
                          </div>
                          <div className="flex-1">
                            <p className="text-xs font-medium text-slate-600 leading-snug mb-2">{pred.reason}</p>
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-24 bg-slate-100 rounded-full overflow-hidden">
                                <div 
                                  className="h-full bg-[#10b981]" 
                                  style={{ width: `${pred.probability}%` }}
                                />
                              </div>
                              <span className="text-[10px] text-slate-400 font-bold">{pred.probability}% Chance</span>
                            </div>
                          </div>
                        </div>
                        <ChevronRight size={16} className="text-slate-300" />
                      </motion.div>
                    ))}
                  </div>
                </>
              )}
            </motion.div>
          )}

          {activeTab === 'history' && (
            <motion.div
              key="history"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-4"
            >
              <div className="flex justify-between items-center px-2">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">History Management</h3>
                <button 
                  onClick={() => setIsEditing(!isEditing)}
                  className="text-[10px] bg-slate-100 text-slate-600 hover:bg-slate-200 px-3 py-1 rounded-full transition-colors font-bold"
                >
                  {isEditing ? 'CANCEL' : '+ ADD NEW'}
                </button>
              </div>

              {isEditing && (
                <motion.div 
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  className="glass-card p-4 space-y-4 overflow-hidden bg-white"
                >
                  {!user ? (
                    <div className="text-center py-4 space-y-3">
                      <p className="text-xs text-slate-400">Data သိမ်းဆည်းဖို့ Login အရင်ဝင်ပေးပါခင်ဗျာ။</p>
                      <button onClick={handleSignIn} className="px-6 py-2 bg-emerald-500 text-white rounded-full text-xs font-bold">LOGIN WITH GOOGLE</button>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1 col-span-2">
                          <label className="text-[10px] text-slate-400 uppercase font-bold">Date</label>
                          <input 
                            type="date" 
                            value={editData.date}
                            onChange={(e) => setEditData({...editData, date: e.target.value})}
                            className="w-full bg-slate-50 border border-slate-100 rounded-lg p-2 text-xs focus:outline-none focus:border-[#10b981] text-slate-700"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-400 uppercase font-bold">11:00 AM</label>
                          <input 
                            type="text" 
                            placeholder="00"
                            maxLength={2}
                            value={editData.s1100}
                            onChange={(e) => setEditData({...editData, s1100: e.target.value})}
                            className="w-full bg-slate-50 border border-slate-100 rounded-lg p-2 text-xs focus:outline-none focus:border-[#10b981] text-slate-700"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-400 uppercase font-bold">12:01 PM</label>
                          <input 
                            type="text" 
                            placeholder="00"
                            maxLength={2}
                            value={editData.s1201}
                            onChange={(e) => setEditData({...editData, s1201: e.target.value})}
                            className="w-full bg-slate-50 border border-slate-100 rounded-lg p-2 text-xs focus:outline-none focus:border-[#10b981] text-slate-700"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-400 uppercase font-bold">03:00 PM</label>
                          <input 
                            type="text" 
                            placeholder="00"
                            maxLength={2}
                            value={editData.s1500}
                            onChange={(e) => setEditData({...editData, s1500: e.target.value})}
                            className="w-full bg-slate-50 border border-slate-100 rounded-lg p-2 text-xs focus:outline-none focus:border-[#10b981] text-slate-700"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-400 uppercase font-bold">04:30 PM</label>
                          <input 
                            type="text" 
                            placeholder="00"
                            maxLength={2}
                            value={editData.s1630}
                            onChange={(e) => setEditData({...editData, s1630: e.target.value})}
                            className="w-full bg-slate-50 border border-slate-100 rounded-lg p-2 text-xs focus:outline-none focus:border-[#10b981] text-slate-700"
                          />
                        </div>
                      </div>
                      <button 
                        onClick={addHistory}
                        className="w-full py-2 bg-[#10b981] text-white font-bold rounded-xl text-sm shadow-lg shadow-emerald-100"
                      >
                        SAVE DATA
                      </button>
                    </>
                  )}
                </motion.div>
              )}

              <div className="glass-card overflow-hidden bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[10px]">
                    <thead>
                      <tr className="border-b border-slate-50 bg-slate-50/50">
                        <th className="p-3 text-slate-400 font-bold">DATE</th>
                        <th className="p-3 text-slate-400 font-bold">11:00</th>
                        <th className="p-3 text-slate-400 font-bold">12:01</th>
                        <th className="p-3 text-slate-400 font-bold">15:00</th>
                        <th className="p-3 text-slate-400 font-bold">16:30</th>
                        <th className="p-3"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((row: any, i) => {
                        const dateStr = format(new Date(row.date), 'yyyy-MM-dd');
                        const dayPredictions = predictionHistory.filter(p => p.date === dateStr);
                        
                        const isCorrect = (session: string, value: string) => {
                          if (!value || value === '--') return false;
                          return dayPredictions.some(p => 
                            p.targetSession.includes(session) && 
                            p.predictions.some((pred: any) => pred.number === value)
                          );
                        };

                        return (
                          <tr key={row.id || i} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                            <td className="p-3 font-mono text-slate-600">{format(new Date(row.date), 'dd MMM')}</td>
                            <td className={`p-3 font-bold ${isCorrect('11:00', row.s1100) ? 'text-emerald-600 bg-emerald-50' : 'text-slate-700'}`}>
                              {row.s1100}
                              {isCorrect('11:00', row.s1100) && <span className="ml-1 text-[8px] align-top">⭐</span>}
                            </td>
                            <td className={`p-3 font-bold ${isCorrect('12:01', row.s1201) ? 'text-emerald-600 bg-emerald-50' : 'text-[#10b981]'}`}>
                              {row.s1201}
                              {isCorrect('12:01', row.s1201) && <span className="ml-1 text-[8px] align-top">⭐</span>}
                            </td>
                            <td className={`p-3 font-bold ${isCorrect('15:00', row.s1500) ? 'text-emerald-600 bg-emerald-50' : 'text-slate-700'}`}>
                              {row.s1500}
                              {isCorrect('15:00', row.s1500) && <span className="ml-1 text-[8px] align-top">⭐</span>}
                            </td>
                            <td className={`p-3 font-bold ${isCorrect('16:30', row.s1630) ? 'text-emerald-600 bg-emerald-50' : 'text-slate-400'}`}>
                              {row.s1630}
                              {isCorrect('16:30', row.s1630) && <span className="ml-1 text-[8px] align-top">⭐</span>}
                            </td>
                            <td className="p-3 text-right">
                              {user && (row.authorUid === user.uid) && (
                                <button 
                                  onClick={() => removeHistory(row.id)}
                                  className="text-slate-300 hover:text-red-400 p-1 transition-colors"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {history.length === 0 && (
                        <tr>
                          <td colSpan={6} className="p-8 text-center text-slate-300">မှတ်တမ်းများ မရှိသေးပါ။</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'analytics' && (
            <motion.div
              key="analytics"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <Analytics history={history} predictionHistory={predictionHistory} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer Info */}
      <footer className="mt-12 text-center space-y-4">
        <div className="flex justify-center gap-4">
          <div className="flex items-center gap-1 text-[10px] text-slate-300">
            <Clock size={12} />
            Updated 2 mins ago
          </div>
          <div className="flex items-center gap-1 text-[10px] text-slate-300">
            <Calendar size={12} />
            Thai SET Index
          </div>
        </div>
        <p className="text-[10px] text-slate-300 leading-relaxed px-8">
          ဤ App သည် AI နည်းပညာဖြင့် Pattern များကို ခွဲခြမ်းစိတ်ဖြာပေးခြင်းသာဖြစ်ပြီး ၁၀၀% မှန်ကန်မှုကို အာမမခံပါ။ ပျော်ရွှင်စရာ အတွေ့အကြုံအတွက်သာ အသုံးပြုပါ။
        </p>
      </footer>
    </div>
  );
}
