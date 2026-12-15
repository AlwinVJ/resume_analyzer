import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { DashboardStats, AnalysisHistoryItem } from '../types';
import { historyApi } from '../services/api/historyApi';
import { resumeApi } from '../services/api/resumeApi';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState } from '../components/common/EmptyState';
import { Button } from '../components/common/Button';
import { STRONG_MATCH_MIN, MODERATE_MATCH_MIN } from '../utils/verdict';
import { ArrowRight, ArrowUpRight, FileSearch, Users } from 'lucide-react';

function getInitials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const DashboardView: React.FC = () => {
  const {
    setCurrentTab,
    openAnalyzeWorkspace,
    openHistorySession,
    activeScreeningSession,
  } = useApp();

  const [stats, setStats] = useState<DashboardStats>({
    totalAnalyzed: 0,
    totalScreeningSessions: 0,
    averageScore: 0,
    topScore: 0,
    recentAnalyses: [],
  });
  const [poolTotal, setPoolTotal] = useState<number | null>(null);
  const [matchItems, setMatchItems] = useState<AnalysisHistoryItem[]>([]);

  useEffect(() => {
    let active = true;

    const applyHistoryStats = (items: AnalysisHistoryItem[]) => {
      if (!Array.isArray(items) || items.length === 0) return;
      const matchesOnly = items.filter(
        (h) => h.score_type !== 'relevance' && typeof h.score === 'number' && Number.isFinite(h.score)
      );
      const totalScore = matchesOnly.reduce((acc, h) => acc + h.score, 0);
      const topScore =
        matchesOnly.length > 0 ? Math.max(...matchesOnly.map((h) => h.score)) : 0;

      setMatchItems(matchesOnly);
      setStats({
        totalAnalyzed: items.length,
        totalScreeningSessions: items.filter((h) => h.type === 'bulk').length,
        averageScore: matchesOnly.length > 0 ? Math.round(totalScore / matchesOnly.length) : 0,
        topScore,
        recentAnalyses: items.slice(0, 6),
      });
    };

    // Hydrate immediately from local history so UI is responsive even if /history fails
    applyHistoryStats(historyApi.getLocalHistory());

    const loadData = async () => {
      try {
        const [history, pool] = await Promise.allSettled([
          historyApi.getHistory(),
          resumeApi.listPool(),
        ]);

        if (!active) return;

        if (history.status === 'fulfilled' && Array.isArray(history.value)) {
          applyHistoryStats(history.value);
        }

        if (pool.status === 'fulfilled' && pool.value) {
          setPoolTotal(pool.value.total);
        }
      } catch {
        // Keep local or default zero state
      }
    };

    void loadData();
    return () => {
      active = false;
    };
  }, []);

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).toUpperCase();

  const singleCount = stats.totalAnalyzed - stats.totalScreeningSessions;
  const strongCount = matchItems.filter((m) => m.score >= STRONG_MATCH_MIN).length;
  const moderateCount = matchItems.filter(
    (m) => m.score >= MODERATE_MATCH_MIN && m.score < STRONG_MATCH_MIN
  ).length;
  const weakCount = matchItems.filter((m) => m.score < MODERATE_MATCH_MIN).length;
  const latestBulkSession = stats.recentAnalyses.find((item) => item.type === 'bulk');

  return (
    <div className="space-y-10">
      {/* Top Editorial Header + Dark Green Start Card */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-charcoal-500">
            Dashboard · {todayFormatted}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-[42px] font-normal text-charcoal-900 tracking-tight leading-[1.12] mt-2">
            Structured evaluation, <span className="italic">beyond keywords.</span>
          </h1>
          <p className="mt-3 text-sm text-charcoal-600 leading-relaxed max-w-xl">
            ResuLens evaluates candidate resumes against target job descriptions with verified skill matching, semantic alignment, and explainable multi-factor scoring.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAnalyzeWorkspace('individual')}
          className="group text-left bg-forest-800 hover:bg-forest-700 text-ivory-50 px-6 py-5 rounded-sm lg:w-72 shrink-0 transition-colors flex flex-col justify-between"
        >
          <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-sage-200">
            Start Here
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-3">
            <span className="font-serif text-2xl font-normal leading-tight">
              Analyze a Resume
            </span>
            <ArrowUpRight className="w-5 h-5 text-sage-200 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0" />
          </div>
          <p className="text-xs text-sage-200/90 mt-1.5">
            One resume, one detailed evaluation report.
          </p>
        </button>
      </div>

      {/* Real Application KPI Strip */}
      <section aria-label="Workspace metrics" className="editorial-rule border-b border-ivory-200">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-ivory-200">
          <div className="py-5 pr-4 lg:pr-6">
            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-500 block">
              Evaluations Recorded
            </span>
            <span className="font-serif text-3xl sm:text-4xl font-normal text-charcoal-900 block mt-2">
              {stats.totalAnalyzed}
            </span>
            <span className="text-xs text-charcoal-500 block mt-1">
              {stats.totalAnalyzed > 0
                ? `${stats.totalScreeningSessions} bulk · ${singleCount} individual`
                : 'No evaluations logged yet'}
            </span>
          </div>

          <div className="py-5 px-4 lg:px-6">
            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-500 block">
              Candidate Pool
            </span>
            <span className="font-serif text-3xl sm:text-4xl font-normal text-charcoal-900 block mt-2">
              {poolTotal !== null ? poolTotal : '—'}
            </span>
            <span className="text-xs text-charcoal-500 block mt-1">
              {poolTotal !== null
                ? `${poolTotal === 1 ? 'Resume' : 'Resumes'} indexed for screening`
                : 'Pool status unavailable'}
            </span>
          </div>

          <div className="py-5 pr-4 sm:px-4 lg:px-6">
            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-500 block">
              Average Match Score
            </span>
            <span className="font-serif text-3xl sm:text-4xl font-normal text-charcoal-900 block mt-2">
              {matchItems.length > 0 ? (
                <>
                  {stats.averageScore}
                  <span className="text-base text-charcoal-400 font-sans">/100</span>
                </>
              ) : (
                '—'
              )}
            </span>
            <span className="text-xs text-charcoal-500 block mt-1">
              {matchItems.length > 0
                ? `Across ${matchItems.length} full match ${matchItems.length === 1 ? 'run' : 'runs'}`
                : 'Excludes pre-screen relevance'}
            </span>
          </div>

          <div className="py-5 pl-4 lg:pl-6">
            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-500 block">
              Top Match Score
            </span>
            <span className="font-serif text-3xl sm:text-4xl font-normal text-charcoal-900 block mt-2">
              {matchItems.length > 0 ? (
                <>
                  {stats.topScore}
                  <span className="text-base text-charcoal-400 font-sans">/100</span>
                </>
              ) : (
                '—'
              )}
            </span>
            <span className="text-xs text-charcoal-500 block mt-1">
              {matchItems.length > 0 ? 'Highest full-analysis match' : 'No full analyses yet'}
            </span>
          </div>
        </div>
      </section>

      {/* Quick Analysis Actions */}
      <section aria-label="Quick Analysis Actions" className="space-y-3">
        <div className="flex items-baseline justify-between">
          <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-500">
            Quick Analysis Actions
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card 1: Resume Analysis */}
          <div className="bg-[#FDFCF8] rounded-sm border border-ivory-200 p-6 shadow-card hover:border-forest-800/40 hover:shadow-card-hover transition-all flex flex-col justify-between">
            <div>
              <div className="w-9 h-9 rounded-sm bg-sage-100/80 border border-sage-200 text-forest-800 flex items-center justify-center mb-4">
                <FileSearch className="w-4 h-4" />
              </div>
              <h2 className="font-serif text-2xl font-normal text-charcoal-900 leading-snug">
                Resume Analysis
              </h2>
              <p className="text-xs sm:text-sm text-charcoal-600 mt-2 leading-relaxed">
                Upload a candidate&apos;s resume and compare it against target job requirements. Receive detailed alignment scoring, skill overlap, missing skills, and relevant evaluation insights.
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-ivory-200 flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-[11px] text-charcoal-500 tracking-tight">
                1 Resume + 1 Job Description
              </span>
              <Button
                variant="primary"
                size="sm"
                onClick={() => openAnalyzeWorkspace('individual')}
                rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
              >
                Start Analysis
              </Button>
            </div>
          </div>

          {/* Card 2: Bulk Candidate Screening */}
          <div className="bg-[#FDFCF8] rounded-sm border border-ivory-200 p-6 shadow-card hover:border-forest-800/40 hover:shadow-card-hover transition-all flex flex-col justify-between">
            <div>
              <div className="w-9 h-9 rounded-sm bg-sage-100/80 border border-sage-200 text-forest-800 flex items-center justify-center mb-4">
                <Users className="w-4 h-4" />
              </div>
              <h2 className="font-serif text-2xl font-normal text-charcoal-900 leading-snug">
                Bulk Candidate Screening
              </h2>
              <p className="text-xs sm:text-sm text-charcoal-600 mt-2 leading-relaxed">
                Screen multiple candidates simultaneously against a job description. Evaluate candidates, compare their profiles, and review matching scores.
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-ivory-200 flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-[11px] text-charcoal-500 tracking-tight">
                Multiple Resumes + 1 Job Description
              </span>
              <Button
                variant="primary"
                size="sm"
                onClick={() => openAnalyzeWorkspace('bulk')}
                rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
              >
                Start Screening
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Split: Recent Activity + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
        {/* Recent Activity (8 cols) */}
        <div className="lg:col-span-8">
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="font-serif text-2xl font-normal text-charcoal-900">
              Recent activity
            </h2>
            {stats.recentAnalyses.length > 0 && (
              <button
                type="button"
                onClick={() => setCurrentTab('history')}
                className="text-xs font-medium text-forest-800 hover:text-forest-600 inline-flex items-center gap-1 transition-colors"
              >
                <span>View Analysis History</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="editorial-rule">
            {stats.recentAnalyses.length > 0 ? (
              <div className="divide-y divide-ivory-200">
                {stats.recentAnalyses.map((item: AnalysisHistoryItem) => {
                  const isRelevance = item.score_type === 'relevance';
                  return (
                    <div
                      key={item.id}
                      onClick={() => openHistorySession(item)}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FDFCF8] px-2 -mx-2 rounded-sm transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-8 h-8 rounded-sm bg-sage-100 text-forest-800 font-mono text-[11px] font-semibold flex items-center justify-center shrink-0">
                          {item.type === 'bulk' ? 'BK' : getInitials(item.candidate_name)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-charcoal-900 truncate group-hover:text-forest-800 transition-colors">
                            {item.candidate_name}
                          </div>
                          <div className="text-xs text-charcoal-500 truncate mt-0.5">
                            {item.job_title} · <span className="font-mono text-[11px]">{item.date}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0 pl-11 sm:pl-0">
                        {isRelevance ? (
                          <div className="flex items-center gap-2.5">
                            <span className="text-[10px] font-mono uppercase tracking-[0.08em] px-2 py-0.5 rounded-sm bg-ivory-100 text-charcoal-600 border border-ivory-200">
                              Pre-Screen
                            </span>
                            <span className="font-serif text-lg text-charcoal-900">
                              Relevance {item.score}
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-3">
                            {item.verdict && <StatusBadge verdict={item.verdict} size="sm" />}
                            <div className="flex items-center gap-2">
                              <span className="font-serif text-lg text-charcoal-900 w-9 text-right">
                                {item.score}%
                              </span>
                              <div className="w-12 h-1.5 bg-ivory-200 rounded-full overflow-hidden hidden sm:block">
                                <div
                                  className={`h-full rounded-full ${
                                    item.score >= STRONG_MATCH_MIN
                                      ? 'bg-forest-800'
                                      : item.score >= MODERATE_MATCH_MIN
                                      ? 'bg-forest-500'
                                      : 'bg-terracotta-500'
                                  }`}
                                  style={{ width: `${Math.min(100, Math.max(0, item.score))}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        <span className="text-xs font-medium text-charcoal-600 group-hover:text-forest-800 inline-flex items-center gap-1">
                          <span className="hidden md:inline">View</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="pt-5">
                <EmptyState
                  title="No Evaluations Recorded Yet"
                  description="Analyze a candidate resume against a job description or screen the candidate pool to populate your evaluation workspace."
                  actionText="Analyze First Resume"
                  onAction={() => openAnalyzeWorkspace('individual')}
                />
              </div>
            )}
          </div>
        </div>

        {/* Quick Actions Rail (4 cols) */}
        <div className="lg:col-span-4 space-y-6">
          <div>
            <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-500 mb-3">
              Quick Actions
            </p>
            <div className="editorial-rule divide-y divide-ivory-200 border-b border-ivory-200">
              <button
                type="button"
                onClick={() => openAnalyzeWorkspace('individual')}
                className="w-full py-3.5 flex items-center justify-between gap-3 text-left group hover:bg-[#FDFCF8] px-1 -mx-1 transition-colors"
              >
                <div>
                  <span className="text-sm font-medium text-charcoal-900 group-hover:text-forest-800 block">
                    Analyze a Resume
                  </span>
                  <span className="text-xs text-charcoal-500 block mt-0.5">
                    Evaluate one candidate in depth.
                  </span>
                </div>
                <ArrowRight className="w-4 h-4 text-charcoal-400 group-hover:text-forest-800 transition-transform group-hover:translate-x-0.5 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openAnalyzeWorkspace('bulk')}
                className="w-full py-3.5 flex items-center justify-between gap-3 text-left group hover:bg-[#FDFCF8] px-1 -mx-1 transition-colors"
              >
                <div>
                  <span className="text-sm font-medium text-charcoal-900 group-hover:text-forest-800 block">
                    Bulk Resume Analysis
                  </span>
                  <span className="text-xs text-charcoal-500 block mt-0.5">
                    Rank candidate pool or upload multiple PDFs.
                  </span>
                </div>
                <ArrowRight className="w-4 h-4 text-charcoal-400 group-hover:text-forest-800 transition-transform group-hover:translate-x-0.5 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setCurrentTab('history')}
                className="w-full py-3.5 flex items-center justify-between gap-3 text-left group hover:bg-[#FDFCF8] px-1 -mx-1 transition-colors"
              >
                <div>
                  <span className="text-sm font-medium text-charcoal-900 group-hover:text-forest-800 block">
                    View Analysis History
                  </span>
                  <span className="text-xs text-charcoal-500 block mt-0.5">
                    Search every past evaluation.
                  </span>
                </div>
                <ArrowRight className="w-4 h-4 text-charcoal-400 group-hover:text-forest-800 transition-transform group-hover:translate-x-0.5 shrink-0" />
              </button>

              {(activeScreeningSession || latestBulkSession) && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeScreeningSession) {
                      setCurrentTab('screening');
                    } else if (latestBulkSession) {
                      openHistorySession(latestBulkSession);
                    }
                  }}
                  className="w-full py-3.5 flex items-center justify-between gap-3 text-left group hover:bg-[#FDFCF8] px-1 -mx-1 transition-colors"
                >
                  <div className="min-w-0">
                    <span className="text-sm font-medium text-charcoal-900 group-hover:text-forest-800 block">
                      Latest Bulk Results
                    </span>
                    <span className="text-xs text-charcoal-500 block mt-0.5 truncate">
                      {activeScreeningSession
                        ? `${activeScreeningSession.candidates.length} candidates · ${
                            activeScreeningSession.screeningMeta?.job_title || 'Active session'
                          }`
                        : `${latestBulkSession?.candidate_name} · ${latestBulkSession?.job_title}`}
                    </span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-charcoal-400 group-hover:text-forest-800 transition-transform group-hover:translate-x-0.5 shrink-0" />
                </button>
              )}
            </div>
          </div>

          {/* Honest Match Distribution (only rendered when full match history exists) */}
          {matchItems.length > 0 && (
            <div className="bg-[#FDFCF8] border border-ivory-200 p-5 rounded-sm">
              <div className="flex items-baseline justify-between mb-4">
                <h3 className="font-serif text-lg font-medium text-charcoal-900">
                  Match breakdown
                </h3>
                <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-charcoal-400">
                  {matchItems.length} {matchItems.length === 1 ? 'run' : 'runs'}
                </span>
              </div>

              <div className="space-y-3 text-xs">
                {[
                  {
                    label: `Strong (${STRONG_MATCH_MIN}–100)`,
                    count: strongCount,
                    bar: 'bg-forest-800',
                  },
                  {
                    label: `Moderate (${MODERATE_MATCH_MIN}–${STRONG_MATCH_MIN - 1})`,
                    count: moderateCount,
                    bar: 'bg-forest-500',
                  },
                  {
                    label: `Weak (0–${MODERATE_MATCH_MIN - 1})`,
                    count: weakCount,
                    bar: 'bg-terracotta-500',
                  },
                ].map((tier) => {
                  const pct = Math.round((tier.count / matchItems.length) * 100);
                  return (
                    <div key={tier.label} className="space-y-1">
                      <div className="flex items-center justify-between font-mono text-[11px] text-charcoal-700">
                        <span>{tier.label}</span>
                        <span>
                          {tier.count} <span className="text-charcoal-400">({pct}%)</span>
                        </span>
                      </div>
                      <div className="w-full h-2 bg-ivory-200/80 rounded-sm overflow-hidden">
                        <div
                          className={`h-full ${tier.bar} transition-all duration-500`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
