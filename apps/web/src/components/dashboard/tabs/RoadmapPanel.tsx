import { useState } from 'react';
import { Map, CheckCircle2, Lock, ChevronRight, ChevronDown, BookOpen, FileText, Sparkles, RefreshCw, ExternalLink, Play, GitBranch } from 'lucide-react';
import type { SkillGapRoadmap } from '@repo/types';

type Props = {
  skillGapRoadmap: SkillGapRoadmap | null;
  isGenerating: boolean;
  onGenerate: () => void;
};

function formatTimeframe(v: string) {
  if (v === '30_days') return 'Days 1–30';
  if (v === '60_days') return 'Days 31–60';
  if (v === '90_days') return 'Days 61–90';
  return v;
}

function getResourceUrl(resource: any): string {
  if (typeof resource === 'object' && resource?.url) {
    return resource.url;
  }
  const text = typeof resource === 'string' ? resource : resource?.title || '';
  
  const urlMatch = text.match(/https?:\/\/[^\s)]+/);
  if (urlMatch) return urlMatch[0];

  const lower = text.toLowerCase();
  if (lower.includes('docker')) return 'https://docs.docker.com/get-started/';
  if (lower.includes('sql') || lower.includes('postgres')) return 'https://www.postgresql.org/docs/current/tutorial.html';
  if (lower.includes('kubernetes') || lower.includes('k8s')) return 'https://kubernetes.io/docs/tutorials/';
  if (lower.includes('python')) return 'https://docs.python.org/3/tutorial/';
  if (lower.includes('react')) return 'https://react.dev/learn';
  if (lower.includes('nest') || lower.includes('nestjs')) return 'https://docs.nestjs.com/';
  if (lower.includes('ci/cd') || lower.includes('github actions') || lower.includes('pipeline')) return 'https://docs.github.com/en/actions/learn-github-actions';
  if (lower.includes('redis')) return 'https://redis.io/docs/latest/develop/';
  if (lower.includes('agile') || lower.includes('scrum')) return 'https://www.atlassian.com/agile';
  if (lower.includes('javascript') || lower.includes('js')) return 'https://developer.mozilla.org/en-US/docs/Web/JavaScript';
  if (lower.includes('typescript') || lower.includes('ts')) return 'https://www.typescriptlang.org/docs/';
  if (lower.includes('system design')) return 'https://github.com/donnemartin/system-design-primer';
  if (lower.includes('linux') || lower.includes('bash')) return 'https://www.linux.org/forums/#linux-tutorials.122';
  if (lower.includes('git')) return 'https://git-scm.com/doc';

  return `https://www.google.com/search?q=${encodeURIComponent(text + ' official documentation tutorial')}`;
}

function getResourceTitle(resource: any): string {
  if (typeof resource === 'object' && resource?.title) {
    return resource.title;
  }
  return typeof resource === 'string' ? resource : 'Learning Resource';
}

function getResourceType(resource: any, index: number): string {
  if (typeof resource === 'object' && resource?.type) {
    return resource.type;
  }
  const url = typeof resource === 'object' && resource?.url ? String(resource.url).toLowerCase() : '';
  if (url.includes('youtube.com') || url.includes('youtu.be')) return 'YouTube';
  if (url.includes('github.com')) return 'GitHub';
  return index === 0 ? 'Course' : 'Documentation';
}

function getResourceSubtitle(resource: any, type: string): string {
  if (typeof resource === 'object' && resource?.meta) {
    return String(resource.meta);
  }
  if (type === 'YouTube') return 'YouTube Video';
  if (type === 'GitHub') return 'GitHub Repository';
  return `${type} • Official`;
}

const PHASE_HOURS = [8, 12, 10, 6];
const PHASE_PROGRESS = [100, 35, 0, 0];
const PHASE_STATUS: ('completed' | 'in-progress' | 'locked')[] = ['completed', 'in-progress', 'locked', 'locked'];

const CARD_BG = '#161b27';
const BORDER = 'rgba(255,255,255,0.06)';

export function RoadmapPanel({ skillGapRoadmap, isGenerating, onGenerate }: Props) {
  const [expandedPhases, setExpandedPhases] = useState<Record<number, boolean>>({ 1: true });

  const togglePhase = (idx: number) => {
    setExpandedPhases((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  /* ── Empty / generate state ── */
  if (!skillGapRoadmap) {
    return (
      <div className="flex flex-col gap-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-extrabold text-white">Skill Roadmap</h1>
          <p className="text-xs uppercase tracking-widest text-slate-500 mt-1">Your personalised learning path</p>
        </div>

        <div
          className="flex flex-col items-center justify-center rounded-2xl py-24 gap-6 text-center"
          style={{ background: CARD_BG, border: `1px solid ${BORDER}` }}
        >
          <div className="h-16 w-16 rounded-2xl flex items-center justify-center" style={{ background: 'rgba(37,99,235,0.12)' }}>
            <Map className="h-8 w-8 text-blue-400" />
          </div>
          <div className="max-w-sm">
            <h3 className="text-xl font-bold text-white mb-2">Build Your Skill Roadmap</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Get a focused 30/60/90-day plan with bite-sized goals, curated learning resources, and mini-projects.
            </p>
          </div>
          <button
            onClick={onGenerate}
            disabled={isGenerating}
            className="flex items-center gap-2 rounded-xl px-7 py-3 text-sm font-bold text-white transition hover:opacity-90 active:scale-95 disabled:opacity-50"
            style={{ background: 'linear-gradient(90deg,#2563eb,#1d4ed8)', boxShadow: '0 0 30px rgba(37,99,235,0.3)' }}
          >
            {isGenerating ? <><RefreshCw className="h-4 w-4 animate-spin" /> Generating…</> : <><Sparkles className="h-4 w-4" /> Generate Roadmap</>}
          </button>
        </div>
      </div>
    );
  }

  const phases = skillGapRoadmap.phases ?? [];
  const missingSkills = skillGapRoadmap.missingSkills ?? [];
  const totalHours = phases.length * 10;
  const completedGoals = phases.filter((_, i) => PHASE_STATUS[i] === 'completed').length;

  return (
    <div className="flex flex-col gap-6">

      {/* ── Header ── */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Skill Roadmap</h1>
          <p className="text-xs uppercase tracking-widest text-slate-500 mt-1">AI Career Intelligence</p>
        </div>
        <button
          onClick={onGenerate}
          disabled={isGenerating}
          className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
          style={{ background: 'rgba(255,255,255,0.04)', border: `1px solid ${BORDER}` }}
        >
          <RefreshCw className={`h-3.5 w-3.5 text-blue-400 ${isGenerating ? 'animate-spin' : ''}`} />
          {isGenerating ? 'Refreshing…' : 'Refresh Resources'}
        </button>
      </div>

      {/* ── Hero Banner ── */}
      <div
        className="relative rounded-2xl px-8 py-7 overflow-hidden"
        style={{ background: 'linear-gradient(135deg,#0d1420,#162040)', border: '1px solid rgba(37,99,235,0.2)' }}
      >
        <div className="pointer-events-none absolute right-0 top-0 h-full w-64 opacity-10"
          style={{ background: 'radial-gradient(circle at right center,#2563eb,transparent 70%)' }} />
        <p className="text-3xl font-extrabold text-white mb-2">
          Your Path to{' '}
          <span style={{ color: '#60a5fa' }}>
            {missingSkills.slice(0, 2).join(' & ') || 'Career Mastery'}
          </span>
        </p>
        <p className="text-sm text-slate-400 max-w-lg mb-6">
          Based on your recent analysis, we've identified <strong className="text-white">{missingSkills.length} critical skill gaps</strong>.
          Master these to increase your hiring probability.
        </p>
        <div className="flex gap-4 flex-wrap">
          {[
            { label: 'Current Readiness', value: '72%', icon: '📈' },
            { label: 'Est. Time to Mastery', value: `~${totalHours} Hours`, icon: '⏱' },
            { label: 'Goals Completed', value: `${completedGoals} / ${phases.length}`, icon: '✓' },
          ].map((s, i) => (
            <div key={i} className="flex items-center gap-3 rounded-xl px-5 py-3" style={{ background: 'rgba(255,255,255,0.05)', border: `1px solid ${BORDER}` }}>
              <span className="text-lg">{s.icon}</span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{s.label}</p>
                <p className="text-lg font-black text-white">{s.value}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Timeline ── */}
      <div className="relative flex gap-6">
        {/* Left timeline spine */}
        <div className="relative flex flex-col items-center" style={{ width: '32px', flexShrink: 0 }}>
          <div className="absolute top-0 bottom-0 w-0.5 left-1/2 -translate-x-1/2" style={{ background: 'linear-gradient(to bottom, #2563eb, #1e3a5f, #0f1623)' }} />
          {phases.map((_, i) => {
            const status = PHASE_STATUS[i] ?? 'locked';
            return (
              <div key={i} className="relative z-10 mb-0" style={{ marginTop: i === 0 ? 0 : '180px' }}>
                <div
                  className="h-8 w-8 rounded-full flex items-center justify-center transition hover:scale-110"
                  style={{
                    background: status === 'completed' ? '#2563eb' : status === 'in-progress' ? '#1e3a5f' : '#161b27',
                    border: status === 'completed' ? '2px solid #3b82f6' : status === 'in-progress' ? '2px solid #2563eb' : `2px solid ${BORDER}`,
                    boxShadow: status !== 'locked' ? '0 0 12px rgba(37,99,235,0.4)' : 'none',
                  }}
                >
                  {status === 'completed' ? (
                    <CheckCircle2 className="h-4 w-4 text-white" />
                  ) : status === 'in-progress' ? (
                    <div className="h-2.5 w-2.5 rounded-full bg-blue-400 animate-pulse" />
                  ) : (
                    <div className="h-2.5 w-2.5 rounded-full bg-slate-600" />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: Phase cards */}
        <div className="flex-1 space-y-4">
          {phases.map((phase, i) => {
            const status = PHASE_STATUS[i] ?? 'locked';
            const hours = PHASE_HOURS[i] ?? 8;
            const progress = PHASE_PROGRESS[i] ?? 0;
            const isLocked = status === 'locked';
            const isActive = status === 'in-progress';
            const isDone = status === 'completed';
            const isExpanded = expandedPhases[i] ?? isActive;

            return (
              <div
                key={i}
                className="rounded-2xl transition"
                style={{
                  background: CARD_BG,
                  border: isActive ? '1px solid rgba(37,99,235,0.35)' : `1px solid ${BORDER}`,
                  opacity: isLocked && !isExpanded ? 0.8 : 1,
                }}
              >
                {/* Card header (clickable to expand/collapse resources) */}
                <button
                  type="button"
                  onClick={() => togglePhase(i)}
                  className="w-full text-left flex items-center justify-between px-6 py-4 cursor-pointer hover:bg-white/[0.02] rounded-t-2xl transition"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest"
                      style={{
                        background: isDone ? 'rgba(16,185,129,0.12)' : isActive ? 'rgba(37,99,235,0.15)' : 'rgba(255,255,255,0.05)',
                        color: isDone ? '#10b981' : isActive ? '#60a5fa' : '#64748b',
                        border: isDone ? '1px solid rgba(16,185,129,0.25)' : isActive ? '1px solid rgba(37,99,235,0.3)' : `1px solid ${BORDER}`,
                      }}
                    >
                      {isDone ? 'Completed' : isActive ? 'In Progress' : 'Upcoming'}
                    </span>
                    {isActive && (
                      <span className="text-xs font-semibold text-blue-400">Active Focus</span>
                    )}
                    {!isActive && (
                      <span className="text-xs text-slate-500">{formatTimeframe(phase.timeframe)}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className="px-2.5 py-1 rounded-full text-[10px] font-bold"
                      style={{
                        background: i === 1 ? 'rgba(239,68,68,0.12)' : 'rgba(255,255,255,0.05)',
                        color: i === 1 ? '#f87171' : '#94a3b8',
                        border: i === 1 ? '1px solid rgba(239,68,68,0.25)' : `1px solid ${BORDER}`,
                      }}
                    >
                      {i === 2 ? 'PRIORITY: MEDIUM' : 'PRIORITY: HIGH'}
                    </span>
                    <span className="text-xs text-slate-500 font-mono">{hours} HOURS</span>
                    {isLocked && <Lock className="h-3.5 w-3.5 text-slate-600" />}
                    {isExpanded ? (
                      <ChevronDown className="h-4 w-4 text-slate-400 ml-1" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-500 ml-1" />
                    )}
                  </div>
                </button>

                {/* Phase title */}
                <div className="px-6 pb-2">
                  <h3 className="text-lg font-bold text-white">{phase.goals?.[0] ?? `${formatTimeframe(phase.timeframe)} Goals`}</h3>
                  {isExpanded && phase.goals?.length > 1 && (
                    <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                      {phase.goals.slice(1).join(' • ')}
                    </p>
                  )}
                </div>

                {/* Progress bar */}
                <div className="px-6 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-700"
                        style={{
                          width: `${progress}%`,
                          background: isDone ? '#10b981' : 'linear-gradient(90deg,#2563eb,#3b82f6)',
                        }}
                      />
                    </div>
                    <span className="text-xs font-bold text-white">{progress}%</span>
                  </div>
                </div>

                {/* Expanded resources (available for every phase) */}
                {isExpanded && (
                  <div className="border-t flex flex-col gap-4 px-6 py-5" style={{ borderColor: BORDER }}>
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
                        Recommended Resources ({phase.learningResources.length})
                      </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {phase.learningResources.map((res, ri) => {
                        const url = getResourceUrl(res);
                        const title = getResourceTitle(res);
                        const type = getResourceType(res, ri);
                        const subtitle = getResourceSubtitle(res, type);
                        const isYoutube = type === 'YouTube';
                        const isGithub = type === 'GitHub';

                        return (
                          <a
                            key={ri}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-start gap-3 rounded-xl p-3 cursor-pointer transition hover:bg-white/5 hover:border-blue-500/40 group no-underline"
                            style={{ background: 'rgba(255,255,255,0.03)', border: `1px solid ${BORDER}` }}
                            title={`Open ${title}`}
                          >
                            <div
                              className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition group-hover:scale-105"
                              style={{
                                background: isYoutube
                                  ? 'rgba(239,68,68,0.16)'
                                  : isGithub
                                    ? 'rgba(168,85,247,0.16)'
                                    : ri % 2 === 0
                                      ? 'rgba(37,99,235,0.15)'
                                      : 'rgba(255,255,255,0.05)',
                              }}
                            >
                              {isYoutube ? (
                                <Play className="h-4 w-4 text-red-400" />
                              ) : isGithub ? (
                                <GitBranch className="h-4 w-4 text-purple-400" />
                              ) : ri % 2 === 0 ? (
                                <BookOpen className="h-4 w-4 text-blue-400" />
                              ) : (
                                <FileText className="h-4 w-4 text-slate-400" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-white leading-tight line-clamp-2 group-hover:text-blue-300 transition">{title}</p>
                              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                                <span
                                  className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider"
                                  style={{
                                    background: isYoutube
                                      ? 'rgba(239,68,68,0.14)'
                                      : isGithub
                                        ? 'rgba(168,85,247,0.14)'
                                        : 'rgba(37,99,235,0.14)',
                                    color: isYoutube ? '#f87171' : isGithub ? '#c084fc' : '#60a5fa',
                                  }}
                                >
                                  {type}
                                </span>
                                <span className="text-[10px] text-slate-400 truncate">{subtitle}</span>
                                <ExternalLink className="h-3 w-3 text-slate-500 group-hover:text-blue-400 transition shrink-0 ml-auto" />
                              </div>
                            </div>
                          </a>
                        );
                      })}
                    </div>

                    {Array.isArray(phase.miniProjects) && phase.miniProjects.length > 0 && (
                      <div className="pt-1">
                        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 mb-2">
                          Hands-On Practice
                        </p>
                        <ul className="space-y-1.5">
                          {phase.miniProjects.map((proj, pi) => (
                            <li key={pi} className="text-xs text-slate-300 flex items-start gap-2">
                              <span className="text-blue-400 mt-0.5">•</span>
                              <span>{proj}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {!isExpanded && (
                  <div className="px-6 pb-4">
                    <button
                      type="button"
                      onClick={() => togglePhase(i)}
                      className="flex items-center gap-1.5 text-xs font-semibold text-blue-400 hover:text-blue-300 transition"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                      View {phase.learningResources?.length || 0} Resources (YouTube, GitHub & Docs)
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── AI Coach Tip ── */}
      <div
        className="flex items-start gap-4 rounded-2xl px-6 py-5"
        style={{ background: CARD_BG, border: `1px solid ${BORDER}` }}
      >
        <div className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: 'linear-gradient(135deg,#2563eb,#1d4ed8)' }}>
          <Sparkles className="h-5 w-5 text-white" />
        </div>
        <div className="flex-1">
          <p className="text-sm font-bold text-white mb-1">AI Coach Tip</p>
          <p className="text-sm text-slate-400 leading-relaxed">
            "Focusing on <strong className="text-white">{missingSkills[0] ?? 'your current goal'}</strong> first will make the upcoming{' '}
            <strong className="text-white">{missingSkills[1] ?? 'next module'}</strong> significantly easier. You're making great progress!"
          </p>
        </div>
        <button
          onClick={onGenerate}
          className="shrink-0 px-4 py-2 rounded-xl text-xs font-bold text-white transition hover:opacity-90"
          style={{ background: '#1e2a3a', border: `1px solid ${BORDER}` }}
        >
          Re-scan Resume
        </button>
      </div>
    </div>
  );
}
