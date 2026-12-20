import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Crosshair,
  Eye,
  Flame,
  MessageSquareWarning,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import type { BulletTrapItem, SkepticAuditResult, SkepticRedFlag } from '@repo/types';

type Props = {
  analysisId: string;
  initialAudit?: SkepticAuditResult | null;
  onDrillBullet: (bullet: string) => void;
};

export function SkepticAuditPanel({ analysisId, initialAudit, onDrillBullet }: Props) {
  const [audit, setAudit] = useState<SkepticAuditResult | null>(initialAudit ?? null);
  const [loading, setLoading] = useState(false);
  const [fetchingSaved, setFetchingSaved] = useState(!initialAudit);
  const [error, setError] = useState<string | null>(null);
  const [riskFilter, setRiskFilter] = useState<'all' | 'high' | 'medium' | 'safe'>('all');
  const [sectionTab, setSectionTab] = useState<'all' | 'flags' | 'traps'>('all');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  useEffect(() => {
    setAudit(initialAudit ?? null);
    if (initialAudit) {
      setFetchingSaved(false);
      return;
    }

    let mounted = true;
    setFetchingSaved(true);
    api
      .get(`/analysis/${analysisId}/skeptic-audit`)
      .then(({ data }) => {
        if (!mounted) return;
        if (data) setAudit(data);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setFetchingSaved(false);
      });

    return () => {
      mounted = false;
    };
  }, [analysisId, initialAudit]);

  const runAudit = async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.post(`/analysis/${analysisId}/skeptic-audit`, {
        forceRefresh,
      });
      setAudit(data);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string | string[] } } };
      const msg = e.response?.data?.message;
      setError(
        Array.isArray(msg)
          ? msg.join(', ')
          : msg || 'Could not generate Red-Flag & Trap Audit. Please retry.',
      );
    } finally {
      setLoading(false);
    }
  };

  const copyDefense = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    } catch {}
  };

  if (fetchingSaved) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
          <RefreshCw className="h-4 w-4 animate-spin text-blue-500" />
          Loading Red-Flag &amp; Trap Audit…
        </div>
      </div>
    );
  }

  if (!audit && !loading) {
    return (
      <div className="mx-auto max-w-3xl py-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 sm:p-10 text-center shadow-sm dark:border-white/10 dark:bg-[#161b27]">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            Hiring Committee Skeptic &amp; Trap Map
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Unlike standard ATS checkers, this puts an adversarial Staff Engineer and skeptical Hiring Manager on your resume to expose <strong>silent rejection red flags</strong> and map out the <strong>exact claims interviewers will grill you on</strong>.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-3 text-left sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                <Eye className="h-4 w-4" /> Part 1: Silent Rejection Radar
              </p>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                Spots unbacked skills, missing live proof, vague ownership, and gives 1-step fixes + interview defense scripts.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                <Crosshair className="h-4 w-4" /> Part 2: Bullet Trap Map
              </p>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                Rates your resume lines by grill risk and lets you click <em>&ldquo;Grill Me on This Bullet&rdquo;</em> inside Mock Interview.
              </p>
            </div>
          </div>

          {error && (
            <div className="mt-5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
              {error}
            </div>
          )}

          <Button
            onClick={() => runAudit(false)}
            className="mt-7 h-12 rounded-xl bg-gradient-to-r from-rose-600 to-orange-600 hover:from-rose-700 hover:to-orange-700 px-8 text-sm font-bold text-white shadow-lg shadow-rose-600/20"
          >
            <Flame className="mr-2 h-4 w-4" />
            Run Skeptic &amp; Trap Audit
          </Button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-[55vh] flex-col items-center justify-center gap-4 text-center">
        <div className="relative flex h-16 w-16 items-center justify-center">
          <div className="h-16 w-16 rounded-full border-4 border-rose-500/20 border-t-rose-500 animate-spin" />
          <ShieldAlert className="absolute h-6 w-6 text-rose-500" />
        </div>
        <div>
          <p className="text-base font-bold text-slate-900 dark:text-white">
            Hiring Committee is scrutinizing your resume…
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Scanning for unbacked skills, missing proof, and high-risk interview traps
          </p>
        </div>
      </div>
    );
  }

  if (!audit) return null;

  const riskScore = audit.rejectionRiskScore ?? 0;
  const riskTone =
    riskScore >= 65
      ? {
          badge: 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
          bar: 'bg-rose-600',
          text: 'text-rose-600 dark:text-rose-400',
        }
      : riskScore >= 35
        ? {
            badge: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
            bar: 'bg-amber-500',
            text: 'text-amber-600 dark:text-amber-400',
          }
        : {
            badge: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
            bar: 'bg-emerald-600',
            text: 'text-emerald-600 dark:text-emerald-400',
          };

  const filteredTraps = (audit.bulletTrapMap || []).filter((item) =>
    riskFilter === 'all' ? true : item.riskLevel === riskFilter,
  );

  const severityStyle = (sev: SkepticRedFlag['severity']) => {
    if (sev === 'critical') {
      return 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';
    }
    if (sev === 'warning') {
      return 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
    }
    return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  };

  const trapRiskStyle = (risk: BulletTrapItem['riskLevel']) => {
    if (risk === 'high') {
      return {
        pill: 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
        label: 'High Grill Risk',
        border: 'border-l-4 border-l-rose-500',
      };
    }
    if (risk === 'medium') {
      return {
        pill: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
        label: 'Medium Risk',
        border: 'border-l-4 border-l-amber-500',
      };
    }
    return {
      pill: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
      label: 'Safe / Grounded',
      border: 'border-l-4 border-l-emerald-500',
    };
  };

  return (
    <div className="space-y-8 pb-10">
      {/* ── Header & Verdict Summary ── */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-7 shadow-sm dark:border-white/10 dark:bg-[#161b27]">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${riskTone.badge}`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                {audit.committeeVerdict}
              </span>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {audit.redFlags?.length || 0} Red Flags · {audit.bulletTrapMap?.length || 0} Claims Mapped
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              Hiring Committee Skeptic &amp; Trap Radar
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {audit.committeeSummary}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-4 shrink-0">
            <div className="w-full sm:w-52 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-slate-900/70">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                <span>Silent Rejection Risk</span>
                <span className={`font-extrabold ${riskTone.text}`}>{riskScore}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${riskTone.bar}`}
                  style={{ width: `${riskScore}%` }}
                />
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => runAudit(true)}
              className="rounded-xl border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              Re-run Audit
            </Button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* ── Quick KPI & View Filter Strip ── */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => setSectionTab('flags')}
          className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
            sectionTab === 'flags'
              ? 'border-rose-400 bg-rose-50/70 dark:border-rose-700 dark:bg-rose-950/30'
              : 'border-slate-200 bg-white hover:border-slate-300 dark:border-white/10 dark:bg-[#161b27] dark:hover:border-white/20'
          }`}
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Critical Red Flags
            </p>
            <p className="mt-1 text-2xl font-extrabold text-rose-600 dark:text-rose-400">
              {(audit.redFlags || []).filter((f) => f.severity === 'critical').length}
              <span className="ml-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                / {audit.redFlags?.length || 0} total
              </span>
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setSectionTab('traps');
            setRiskFilter('high');
          }}
          className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
            sectionTab === 'traps' && riskFilter === 'high'
              ? 'border-amber-400 bg-amber-50/70 dark:border-amber-700 dark:bg-amber-950/30'
              : 'border-slate-200 bg-white hover:border-slate-300 dark:border-white/10 dark:bg-[#161b27] dark:hover:border-white/20'
          }`}
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              High Grill-Risk Claims
            </p>
            <p className="mt-1 text-2xl font-extrabold text-amber-600 dark:text-amber-400">
              {(audit.bulletTrapMap || []).filter((t) => t.riskLevel === 'high').length}
              <span className="ml-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                / {audit.bulletTrapMap?.length || 0} mapped
              </span>
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <Crosshair className="h-5 w-5" />
          </div>
        </button>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#161b27]">
          <div className="w-full">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              View Mode
            </p>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
              {[
                { key: 'all', label: 'Both' },
                { key: 'flags', label: 'Red Flags' },
                { key: 'traps', label: 'Trap Map' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setSectionTab(t.key as 'all' | 'flags' | 'traps')}
                  className={`rounded-lg py-1.5 text-[11px] font-bold transition ${
                    sectionTab === t.key
                      ? 'bg-white text-blue-600 shadow-sm dark:bg-slate-800 dark:text-blue-400'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* PART 1: SILENT REJECTION RED FLAGS                             */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {(sectionTab === 'all' || sectionTab === 'flags') && (
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900 dark:text-white">
              <AlertTriangle className="h-5 w-5 text-rose-500" />
              Part 1: Silent Rejection Red Flags
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Unspoken concerns a hiring manager notices in 10 seconds—and how to neutralize them before applying.
            </p>
          </div>
        </div>

        {audit.redFlags?.length === 0 ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300 flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 shrink-0" />
            No major red flags detected. Your resume claims align well with your evidence!
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {audit.redFlags.map((flag, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#161b27] space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${severityStyle(flag.severity)}`}
                    >
                      {flag.severity}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {flag.category}
                    </span>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    {flag.redFlag}
                  </h3>
                  {flag.evidenceFromResume && (
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">Observed in resume:</span>{' '}
                      {flag.evidenceFromResume}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/25">
                    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1">
                      <Wrench className="h-3.5 w-3.5" /> Resume Fix Action
                    </p>
                    <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {flag.fixAction}
                    </p>
                  </div>

                  <div className="rounded-xl border border-blue-200/80 bg-blue-50/70 p-3.5 dark:border-blue-900/60 dark:bg-blue-950/25">
                    <div className="flex items-center justify-between mb-1">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                        <MessageSquareWarning className="h-3.5 w-3.5" /> Interview Verbal Defense
                      </p>
                      <button
                        type="button"
                        onClick={() => copyDefense(flag.verbalDefense, idx)}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        {copiedIdx === idx ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      &ldquo;{flag.verbalDefense}&rdquo;
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* PART 2: RESUME CROSS-EXAMINATION TRAP MAP                      */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {(sectionTab === 'all' || sectionTab === 'traps') && (
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900 dark:text-white">
              <Crosshair className="h-5 w-5 text-amber-500" />
              Part 2: Resume Cross-Examination Trap Map
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              See which exact claims on your resume will trigger deep technical grilling—and test yourself live.
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
            {(['all', 'high', 'medium', 'safe'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setRiskFilter(lvl)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition ${
                  riskFilter === lvl
                    ? 'bg-white text-blue-600 shadow-sm dark:bg-slate-800 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {lvl === 'all' ? 'All Claims' : lvl}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {filteredTraps.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 dark:border-white/10 dark:bg-[#161b27] dark:text-slate-400">
              No claims match the selected risk filter. Try switching to <strong>All Claims</strong>.
            </div>
          ) : (
            filteredTraps.map((item, idx) => {
            const style = trapRiskStyle(item.riskLevel);
            return (
              <div
                key={idx}
                className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#161b27] space-y-4 ${style.border}`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${style.pill}`}
                      >
                        {style.label}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {item.section}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      &ldquo;{item.bullet}&rdquo;
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">Why interviewers target this:</span>{' '}
                      {item.whyGrillable}
                    </p>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onDrillBullet(item.bullet)}
                    className="shrink-0 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 h-9 shadow-sm"
                  >
                    <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                    Grill Me on This Bullet →
                  </Button>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-slate-900/60">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 mb-2">
                      Expected Cross-Examination Questions
                    </p>
                    <ul className="space-y-2">
                      {(item.trapQuestions || []).map((q, qi) => (
                        <li key={qi} className="flex gap-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          <span className="font-bold text-rose-500 shrink-0">{qi + 1}.</span>
                          <span>{q}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-slate-900/60">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-2">
                      What a Strong Answer Must Cover
                    </p>
                    <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {item.strongDefenseOutline}
                    </p>
                  </div>
                </div>
              </div>
            );
          })
          )}
        </div>
      </section>
      )}
    </div>
  );
}
