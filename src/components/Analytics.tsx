import React, { useMemo } from 'react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  LineChart,
  Line,
  Cell
} from 'recharts';
import { TrendingUp, Target, Award, BarChart3 } from 'lucide-react';
import { TwoDResult } from '../services/geminiService';
import { format, subDays, isSameDay } from 'date-fns';

interface AnalyticsProps {
  history: TwoDResult[];
  predictionHistory: any[];
}

export const Analytics: React.FC<AnalyticsProps> = ({ history, predictionHistory }) => {
  // 1. Calculate Number Frequency (Top 10) with Recency and Streaks
  const frequencyData = useMemo(() => {
    const stats: Record<string, { count: number; lastSeen: string; streak: number }> = {};
    
    // Process history from oldest to newest to calculate streaks
    const sortedHistory = [...history].sort((a, b) => a.date.localeCompare(b.date));
    
    sortedHistory.forEach(row => {
      [row.s1100, row.s1201, row.s1500, row.s1630].forEach(num => {
        if (num && num !== '--') {
          if (!stats[num]) {
            stats[num] = { count: 0, lastSeen: '', streak: 0 };
          }
          stats[num].count += 1;
          stats[num].lastSeen = row.date;
        }
      });
    });

    // Calculate current streaks (consecutive days)
    Object.keys(stats).forEach(num => {
      let streak = 0;
      for (let i = 0; i < history.length; i++) {
        const row = history[i];
        const hasNum = [row.s1100, row.s1201, row.s1500, row.s1630].includes(num);
        if (hasNum) {
          streak++;
        } else if (streak > 0) {
          // If we found a gap and already had a streak, that was the most recent streak
          break;
        }
      }
      stats[num].streak = streak;
    });

    return Object.entries(stats)
      .map(([number, data]) => ({ 
        number, 
        count: data.count, 
        lastSeen: data.lastSeen,
        streak: data.streak
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [history]);

  // 2. Calculate Accuracy over time (Last 7 days)
  const accuracyData = useMemo(() => {
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const date = subDays(new Date(), i);
      return format(date, 'yyyy-MM-dd');
    }).reverse();

    return last7Days.map(dateStr => {
      const dayResults = history.find(h => h.date === dateStr);
      const dayPredictions = predictionHistory.filter(p => p.date === dateStr);
      
      let totalPredictions = 0;
      let correctPredictions = 0;

      if (dayResults && dayPredictions.length > 0) {
        dayPredictions.forEach(pred => {
          totalPredictions++;
          const sessionKey = pred.targetSession.includes('11:00') ? 's1100' :
                             pred.targetSession.includes('12:01') ? 's1201' :
                             pred.targetSession.includes('15:00') ? 's1500' :
                             pred.targetSession.includes('16:30') ? 's1630' : null;
          
          if (sessionKey) {
            const actualValue = (dayResults as any)[sessionKey];
            if (actualValue && actualValue !== '--') {
              const isMatch = pred.predictions.some((p: any) => p.number === actualValue);
              if (isMatch) correctPredictions++;
            }
          }
        });
      }

      const accuracy = totalPredictions > 0 ? Math.round((correctPredictions / totalPredictions) * 100) : 0;
      return {
        date: format(new Date(dateStr), 'dd MMM'),
        accuracy
      };
    });
  }, [history, predictionHistory]);

  // 3. Overall Stats
  const overallStats = useMemo(() => {
    let total = 0;
    let correct = 0;

    predictionHistory.forEach(pred => {
      const dayResults = history.find(h => h.date === pred.date);
      if (dayResults) {
        total++;
        const sessionKey = pred.targetSession.includes('11:00') ? 's1100' :
                           pred.targetSession.includes('12:01') ? 's1201' :
                           pred.targetSession.includes('15:00') ? 's1500' :
                           pred.targetSession.includes('16:30') ? 's1630' : null;
        
        if (sessionKey) {
          const actualValue = (dayResults as any)[sessionKey];
          if (actualValue && actualValue !== '--') {
            const isMatch = pred.predictions.some((p: any) => p.number === actualValue);
            if (isMatch) correct++;
          }
        }
      }
    });

    return {
      total,
      correct,
      rate: total > 0 ? Math.round((correct / total) * 100) : 0
    };
  }, [history, predictionHistory]);

  return (
    <div className="space-y-6">
      {/* Accuracy Cards */}
      <div className="grid grid-cols-2 gap-4">
        <div className="glass-card p-4 bg-emerald-50 border-emerald-100">
          <div className="flex items-center gap-2 mb-2">
            <Target size={16} className="text-emerald-600" />
            <span className="text-[10px] font-bold text-emerald-600 uppercase">Overall Accuracy</span>
          </div>
          <p className="text-3xl font-black text-emerald-700">{overallStats.rate}%</p>
          <p className="text-[10px] text-emerald-500 mt-1">From {overallStats.total} predictions</p>
        </div>
        <div className="glass-card p-4 bg-blue-50 border-blue-100">
          <div className="flex items-center gap-2 mb-2">
            <Award size={16} className="text-blue-600" />
            <span className="text-[10px] font-bold text-blue-600 uppercase">Correct Hits</span>
          </div>
          <p className="text-3xl font-black text-blue-700">{overallStats.correct}</p>
          <p className="text-[10px] text-blue-500 mt-1">Successful matches</p>
        </div>
      </div>

      {/* Accuracy Trend Chart */}
      <div className="glass-card p-6 bg-white">
        <div className="flex items-center gap-2 mb-6">
          <TrendingUp size={18} className="text-slate-400" />
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Accuracy Trend (Last 7 Days)</h3>
        </div>
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={accuracyData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis 
                dataKey="date" 
                axisLine={false} 
                tickLine={false} 
                tick={{ fontSize: 10, fill: '#94a3b8' }}
                dy={10}
              />
              <YAxis 
                axisLine={false} 
                tickLine={false} 
                tick={{ fontSize: 10, fill: '#94a3b8' }}
                domain={[0, 100]}
              />
              <Tooltip 
                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                labelStyle={{ fontSize: '10px', fontWeight: 'bold' }}
              />
              <Line 
                type="monotone" 
                dataKey="accuracy" 
                stroke="#10b981" 
                strokeWidth={3} 
                dot={{ r: 4, fill: '#10b981', strokeWidth: 2, stroke: '#fff' }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Frequency Chart */}
      <div className="glass-card p-6 bg-white">
        <div className="flex items-center gap-2 mb-6">
          <BarChart3 size={18} className="text-slate-400" />
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Top 10 Hot Numbers & Streaks</h3>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={frequencyData} layout="vertical" margin={{ left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
              <XAxis type="number" hide />
              <YAxis 
                dataKey="number" 
                type="category" 
                axisLine={false} 
                tickLine={false} 
                tick={{ fontSize: 12, fontWeight: 'bold', fill: '#1e293b' }}
              />
              <Tooltip 
                cursor={{ fill: '#f8fafc' }}
                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="bg-white p-3 rounded-xl shadow-xl border border-slate-100">
                        <p className="text-sm font-black text-slate-800 mb-1">Number: {data.number}</p>
                        <p className="text-[10px] text-slate-500">Total Hits: <span className="font-bold text-emerald-600">{data.count}</span></p>
                        <p className="text-[10px] text-slate-500">Last Seen: <span className="font-bold text-blue-600">{format(new Date(data.lastSeen), 'dd MMM yyyy')}</span></p>
                        {data.streak > 1 && (
                          <p className="text-[10px] text-slate-500">Current Streak: <span className="font-bold text-orange-600">{data.streak} Days</span></p>
                        )}
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                {frequencyData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={index < 3 ? '#10b981' : '#94a3b8'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        
        {/* Streak Details Table */}
        <div className="mt-6 border-t border-slate-50 pt-6">
          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4">Hot Number Insights</h4>
          <div className="space-y-2">
            {frequencyData.slice(0, 5).map((item, i) => (
              <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-slate-50/50 border border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white shadow-sm flex items-center justify-center font-black text-slate-700">
                    {item.number}
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400 font-medium">Last Seen</p>
                    <p className="text-xs font-bold text-slate-700">{format(new Date(item.lastSeen), 'dd MMM yyyy')}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-slate-400 font-medium">Recent Streak</p>
                  <p className={`text-xs font-bold ${item.streak > 1 ? 'text-orange-500' : 'text-slate-700'}`}>
                    {item.streak} {item.streak > 1 ? 'Days' : 'Day'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
