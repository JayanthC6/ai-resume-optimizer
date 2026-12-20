import { jsPDF } from 'jspdf';
import { CheckCircle2, AlertTriangle, BookOpen, Code2, Video, Sparkles, Download, RefreshCw } from 'lucide-react';
import type { InterviewEvaluation, InterviewSession } from '@repo/types';

interface Props {
  evaluation: InterviewEvaluation;
  session: InterviewSession;
  onRestart: () => void;
  onPracticeWeakness?: (focusClaim: string, mode?: 'Behavioral' | 'Technical' | 'Mixed') => void;
}

/* ── Hexagon radar chart with theme-aware strokes ── */
function RadarHex({ scores }: { scores: number[] }) {
  const cx = 80, cy = 80, r = 60;
  const n = scores.length || 3;
  const points = (radius: number) =>
    Array.from({ length: n }, (_, i) => {
      const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
      return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
    });
  const scorePts = points(r).map(([x, y], i) => {
    const p = Math.max(0.1, (scores[i] ?? 0.5) / 100);
    return [cx + (x - cx) * p, cy + (y - cy) * p];
  }).map(p => p.join(',')).join(' ');

  return (
    <svg width="160" height="160" viewBox="0 0 160 160" className="shrink-0">
      {/* bg rings */}
      {[0.25, 0.5, 0.75, 1].map((f, i) => (
        <polygon
          key={i}
          points={points(r * f).map(p => p.join(',')).join(' ')}
          fill="none"
          stroke="currentColor"
          className="text-slate-200 dark:text-white/10"
          strokeWidth={1}
        />
      ))}
      {/* axes */}
      {points(r).map(([x, y], i) => (
        <line
          key={i}
          x1={cx}
          y1={cy}
          x2={x}
          y2={y}
          stroke="currentColor"
          className="text-slate-200 dark:text-white/10"
          strokeWidth={1}
        />
      ))}
      {/* score area */}
      <polygon points={scorePts} fill="rgba(37,99,235,0.25)" stroke="#2563eb" strokeWidth={2} />
    </svg>
  );
}

/* ── Bar with label ── */
function ScoreBar({ label, value, color = '#f97316' }: { label: string; value: number; color?: string }) {
  return (
    <div>
      <div className="flex justify-between text-sm mb-1.5">
        <span className="text-slate-900 dark:text-white font-medium">{label}</span>
        <span className="font-bold" style={{ color }}>{value}%</span>
      </div>
      <div className="h-2 rounded-full overflow-hidden bg-slate-100 dark:bg-white/10 border border-slate-200/50 dark:border-transparent">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${value}%`, background: color }} />
      </div>
    </div>
  );
}

export function InterviewResults({ evaluation, session, onRestart, onPracticeWeakness }: Props) {
  const overall = evaluation.overall_score ?? 0;
  const tech = evaluation.technical_score ?? 0;
  const comm = evaluation.communication_score ?? 0;
  const ps = evaluation.problem_solving_score ?? Math.round((tech + comm) / 2);
  const projected = evaluation.projected_score ?? Math.min(98, overall + 6);
  const delta = evaluation.delta_from_previous;

  const sessionId = session.id?.slice(0, 6)?.toUpperCase() ?? 'HL8291';

  const strengths = evaluation.core_strengths ?? [];
  const improvements = evaluation.areas_for_improvement ?? [];

  const verdictText =
    evaluation.verdict_summary?.trim() ||
    (overall >= 80
      ? `Strong performance for ${session.jobTitle || 'Target Role'} interviews — refine the growth areas below for top-tier consistency.`
      : overall >= 60
        ? `Solid foundation for ${session.jobTitle || 'Target Role'} roles — targeted drills on the weak spots below will boost confidence.`
        : `Developing readiness for ${session.jobTitle || 'Target Role'} interviews — review the targeted practice plan below before retrying.`);

  const deltaDisplay =
    delta === null || delta === undefined
      ? { label: 'Session History:', value: 'First Completed Session', cls: 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300' }
      : delta > 0
        ? { label: 'vs last:', value: `+${delta}% from last session`, cls: 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-400' }
        : delta < 0
          ? { label: 'vs last:', value: `${delta}% from last session`, cls: 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/40 text-amber-700 dark:text-amber-400' }
          : { label: 'vs last:', value: 'Same as last session', cls: 'bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900/40 text-blue-700 dark:text-blue-400' };

  const iconForType = (t: string) => {
    if (t === 'guide') return BookOpen;
    if (t === 'challenge') return Code2;
    return Video;
  };

  const practiceItems =
    evaluation.recommended_practice && evaluation.recommended_practice.length > 0
      ? evaluation.recommended_practice.map((p) => ({
          icon: iconForType(p.type),
          label: p.label,
          sub: p.topic,
          focus: p.focusPrompt || p.topic,
          mode: (p.type === 'challenge' ? 'Technical' : 'Mixed') as 'Technical' | 'Mixed',
        }))
      : (improvements.length > 0
          ? improvements
          : ['Deepen technical trade-offs', 'Use STAR structure for behavioral questions', 'Explain edge cases clearly']
        )
          .slice(0, 3)
          .map((imp, idx) => ({
            icon: idx === 0 ? BookOpen : idx === 1 ? Code2 : Video,
            label: idx === 0 ? 'Focused Concept Review' : idx === 1 ? 'Targeted Technical Drill' : 'Behavioral Follow-Up Drill',
            sub: imp,
            focus: imp,
            mode: (idx === 1 ? 'Technical' : 'Mixed') as 'Technical' | 'Mixed',
          }));

  const handleDownload = () => {
    const doc = new jsPDF();
    let y = 16;
    doc.setFontSize(16); doc.text('HiredLens Interview Report', 14, y); y += 10;
    doc.setFontSize(11);
    doc.text(`Role: ${session.jobTitle}`, 14, y); y += 7;
    doc.text(`Score: ${overall}/100`, 14, y); y += 10;
    doc.setFontSize(12); doc.text('Strengths', 14, y); y += 7;
    doc.setFontSize(10);
    strengths.forEach(s => { const l = doc.splitTextToSize(`- ${s}`, 180); doc.text(l, 14, y); y += l.length * 5; });
    y += 5;
    doc.setFontSize(12); doc.text('Areas for Improvement', 14, y); y += 7;
    doc.setFontSize(10);
    improvements.forEach(s => { const l = doc.splitTextToSize(`- ${s}`, 180); doc.text(l, 14, y); y += l.length * 5; });
    doc.save(`interview-report-${session.id}.pdf`);
  };

  return (
    <div className="space-y-6 pb-10">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-blue-600 dark:text-sky-400">Performance Insights</h1>
          <div
            className="flex items-center gap-2 mt-1 text-xs font-bold uppercase tracking-widest px-3 py-1 rounded-full w-fit bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/10"
          >
            Session ID: #{sessionId}
          </div>
        </div>
        <button
          onClick={handleDownload}
          className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-slate-700 dark:text-white bg-white dark:bg-[#1e2a3a] border border-slate-200 dark:border-white/10 shadow-sm transition hover:bg-slate-50 dark:hover:bg-white/5"
        >
          <Download className="h-3.5 w-3.5" /> Download Report
        </button>
      </div>

      {/* ── Top metric strip ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Aggregate rating */}
        <div className="rounded-2xl p-6 bg-white dark:bg-[#161b27] border border-slate-200 dark:border-white/10 shadow-sm dark:shadow-none">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400 mb-3">Aggregate Rating</p>
          <div className="flex items-baseline gap-2 mb-3">
            <span className="text-6xl font-black text-slate-900 dark:text-white">{overall}</span>
            <span className="text-2xl font-bold text-slate-400 dark:text-slate-500">/100</span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
            {verdictText}
          </p>
          <div className="flex gap-3 flex-wrap">
            <div className="px-3 py-2 rounded-xl text-xs bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/40 text-blue-700 dark:text-blue-400">
              <p className="text-[9px] text-slate-500 dark:text-slate-400 mb-0.5">Tier:</p>
              <p className="font-bold">{overall >= 80 ? 'Advanced' : overall >= 60 ? 'Intermediate' : 'Beginner'}</p>
            </div>
            <div className={`px-3 py-2 rounded-xl text-xs border ${deltaDisplay.cls}`}>
              <p className="text-[9px] text-slate-500 dark:text-slate-400 mb-0.5">{deltaDisplay.label}</p>
              <p className="font-bold">{deltaDisplay.value}</p>
            </div>
          </div>
        </div>

        {/* Radar + bars */}
        <div className="rounded-2xl p-6 bg-white dark:bg-[#161b27] border border-slate-200 dark:border-white/10 shadow-sm dark:shadow-none">
          <div className="flex items-center gap-6">
            <RadarHex scores={[comm, tech, ps]} />
            <div className="flex-1 space-y-4">
              <ScoreBar label="Communication" value={comm} color="#f97316" />
              <ScoreBar label="Technical Depth" value={tech} color="#2563eb" />
              <ScoreBar label="Problem Solving" value={ps} color="#10b981" />
            </div>
          </div>
        </div>
      </div>

      {/* ── Strengths + Growth areas ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Key Strengths */}
        <div className="rounded-2xl p-6 bg-white dark:bg-[#161b27] border border-blue-200 dark:border-blue-900/40 border-l-4 border-l-blue-600 shadow-sm dark:shadow-none">
          <div className="flex items-center gap-2 mb-5">
            <CheckCircle2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Key Strengths</h3>
          </div>
          <div className="space-y-5">
            {(strengths.length > 0 ? strengths : ['Communication clarity', 'Confidence', 'Culture fit']).slice(0, 3).map((s, i) => {
              const parts = s.split(':');
              const title = parts.length > 1 ? parts[0].trim() : `Strength ${i + 1}`;
              const desc = parts.length > 1 ? parts.slice(1).join(':').trim() : s;
              return (
                <div key={i} className="flex gap-3 items-start">
                  <div className="h-6 w-6 rounded-lg flex items-center justify-center shrink-0 text-xs font-black bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/40">
                    {i + 1}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{title}:</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5">{desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Growth Areas */}
        <div className="rounded-2xl p-6 bg-white dark:bg-[#161b27] border border-amber-200 dark:border-amber-900/40 border-l-4 border-l-amber-500 shadow-sm dark:shadow-none">
          <div className="flex items-center gap-2 mb-5">
            <AlertTriangle className="h-5 w-5 text-amber-500 dark:text-amber-400" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Growth Areas</h3>
          </div>
          <div className="space-y-5">
            {(improvements.length > 0 ? improvements : ['Be more specific', 'Improve pacing', 'Cover edge cases']).slice(0, 3).map((s, i) => {
              const parts = s.split(':');
              const title = parts.length > 1 ? parts[0].trim() : `Area ${i + 1}`;
              const desc = parts.length > 1 ? parts.slice(1).join(':').trim() : s;
              return (
                <div key={i} className="flex gap-3 items-start">
                  <div className="h-6 w-6 rounded-lg flex items-center justify-center shrink-0 text-xs font-black bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/40">
                    {i + 1}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{title}:</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5">{desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Master Weaknesses Hero Card ── */}
      <div className="rounded-2xl px-8 py-7 relative overflow-hidden bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white shadow-xl border border-blue-900/30">
        <div className="pointer-events-none absolute right-0 top-0 h-full w-64 opacity-15 bg-[radial-gradient(circle_at_right_center,#2563eb,transparent_70%)]" />

        <div className="mb-6 pr-14">
          <h2 className="text-2xl font-extrabold text-white mb-2">Master Your Weaknesses</h2>
          <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
            Our AI generated these targeted drills from your transcript. Addressing them can lift your projected readiness score to <strong className="text-white font-bold">{projected}%</strong>.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {practiceItems.map((item, idx) => {
            const Icon = item.icon;
            return (
              <button
                key={`${item.label}-${idx}`}
                type="button"
                onClick={() =>
                  onPracticeWeakness
                    ? onPracticeWeakness(item.focus, item.mode)
                    : onRestart()
                }
                className="flex items-center justify-between gap-4 rounded-xl p-4 text-left transition hover:bg-white/15 bg-white/10 border border-white/10 text-white group"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 bg-white/10 border border-white/10">
                    <Icon className="h-4 w-4 text-blue-300" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white">{item.label}</p>
                    <p className="text-xs text-slate-300 mt-0.5 line-clamp-2">{item.sub}</p>
                  </div>
                </div>
                <span className="shrink-0 text-[11px] font-bold text-blue-300 opacity-80 group-hover:opacity-100">
                  Practice →
                </span>
              </button>
            );
          })}

          {/* Floating sparkles */}
          <div className="absolute right-8 top-8 h-12 w-12 rounded-full flex items-center justify-center bg-blue-500/20 border border-blue-400/30">
            <Sparkles className="h-6 w-6 text-blue-400" />
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex gap-3 mt-6 flex-wrap">
          <button
            onClick={onRestart}
            className="flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10 border border-white/20"
          >
            <RefreshCw className="h-4 w-4" /> Retake Interview
          </button>
          <button
            onClick={handleDownload}
            className="flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition hover:opacity-95 bg-gradient-to-r from-blue-600 to-blue-700 shadow-md shadow-blue-600/30"
          >
            <Download className="h-4 w-4" /> Download Report
          </button>
        </div>
      </div>
    </div>
  );
}
