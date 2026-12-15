import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { AnalysisHistoryItem, MatchVerdict } from '../types';
import { historyApi } from '../services/api/historyApi';
import { Button } from '../components/common/Button';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorAlert } from '../components/common/ErrorAlert';
import { STRONG_MATCH_MIN, MODERATE_MATCH_MIN } from '../utils/verdict';
import { Search, Trash2, ArrowRight, Loader2 } from 'lucide-react';

function getInitials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

type SortOption = 'newest' | 'score-desc' | 'name-asc';

export const HistoryView: React.FC = () => {
  const { openAnalyzeWorkspace, openHistorySession } = useApp();

  const [historyItems, setHistoryItems] = useState<AnalysisHistoryItem[]>(() =>
    historyApi.getLocalHistory()
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'single' | 'bulk'>('all');
  const [filterVerdict, setFilterVerdict] = useState<'all' | MatchVerdict>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  const loadHistory = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const items = await historyApi.getHistory();
      setHistoryItems(Array.isArray(items) ? items : []);
    } catch {
      setHistoryItems(historyApi.getLocalHistory());
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const handleDeleteItem = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await historyApi.deleteHistoryItem(id);
    setHistoryItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearAll = async () => {
    if (window.confirm('Clear all saved analysis history on this browser?')) {
      await historyApi.clearHistory();
      setHistoryItems([]);
    }
  };

  const singleCount = historyItems.filter((i) => i.type === 'single').length;
  const bulkCount = historyItems.filter((i) => i.type === 'bulk').length;

  const filteredAndSortedHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = historyItems.filter((item) => {
      const matchesSearch =
        !q ||
        (item.candidate_name || '').toLowerCase().includes(q) ||
        (item.file_name || '').toLowerCase().includes(q) ||
        (item.job_title || '').toLowerCase().includes(q);
      const matchesType = filterType === 'all' || item.type === filterType;
      const matchesVerdict = filterVerdict === 'all' || item.verdict === filterVerdict;
      return matchesSearch && matchesType && matchesVerdict;
    });

    const sorted = [...filtered];
    if (sortBy === 'score-desc') {
      sorted.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    } else if (sortBy === 'name-asc') {
      sorted.sort((a, b) => (a.candidate_name || '').localeCompare(b.candidate_name || ''));
    }
    return sorted;
  }, [historyItems, searchQuery, filterType, filterVerdict, sortBy]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-charcoal-500">
            Analysis History
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal text-charcoal-900 tracking-tight mt-2">
            Every evaluation, in one place
          </h1>
          <p className="text-sm text-charcoal-600 mt-1.5">
            {historyItems.length === 0
              ? 'Completed individual analyses and bulk screening sessions will appear here.'
              : `${historyItems.length} ${historyItems.length === 1 ? 'evaluation' : 'evaluations'} on record. Search by candidate, file or role, then open any report.`}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {historyItems.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleClearAll}
              leftIcon={<Trash2 className="w-3.5 h-3.5 text-rose-700" />}
            >
              Clear history
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={() => openAnalyzeWorkspace('individual')}
          >
            New analysis
          </Button>
        </div>
      </div>

      {loadError && (
        <ErrorAlert
          title="History Unavailable"
          message={loadError}
          onRetry={loadHistory}
          onDismiss={() => setLoadError(null)}
        />
      )}

      {/* Search, Filter Tabs & Sort Bar */}
      <div className="editorial-rule pt-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-charcoal-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search candidate, file or role"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm bg-[#FDFCF8] border border-ivory-200 rounded-sm text-charcoal-900 placeholder:text-charcoal-400 focus:outline-none focus:border-forest-800 transition-colors"
            />
          </div>

          <div className="inline-flex border border-ivory-200 bg-[#FDFCF8] rounded-sm overflow-hidden text-xs">
            <button
              type="button"
              onClick={() => setFilterType('all')}
              className={`px-3 py-1.5 transition-colors border-r border-ivory-200 ${
                filterType === 'all'
                  ? 'bg-forest-800 text-ivory-50 font-medium'
                  : 'text-charcoal-700 hover:bg-ivory-100'
              }`}
            >
              All <span className="font-mono text-[10px] opacity-75 ml-1">{historyItems.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterType('single')}
              className={`px-3 py-1.5 transition-colors border-r border-ivory-200 ${
                filterType === 'single'
                  ? 'bg-forest-800 text-ivory-50 font-medium'
                  : 'text-charcoal-700 hover:bg-ivory-100'
              }`}
            >
              Individual <span className="font-mono text-[10px] opacity-75 ml-1">{singleCount}</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterType('bulk')}
              className={`px-3 py-1.5 transition-colors ${
                filterType === 'bulk'
                  ? 'bg-forest-800 text-ivory-50 font-medium'
                  : 'text-charcoal-700 hover:bg-ivory-100'
              }`}
            >
              Bulk <span className="font-mono text-[10px] opacity-75 ml-1">{bulkCount}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <select
            value={filterVerdict}
            onChange={(e) => setFilterVerdict(e.target.value as 'all' | MatchVerdict)}
            aria-label="Filter by verdict"
            className="bg-[#FDFCF8] border border-ivory-200 rounded-sm px-2.5 py-1.5 text-xs text-charcoal-800 focus:outline-none focus:border-forest-800"
          >
            <option value="all">All Verdicts</option>
            <option value="Strong Match">Strong Match</option>
            <option value="Moderate Match">Moderate Match</option>
            <option value="Weak Match">Weak Match</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Sort history records"
            className="bg-[#FDFCF8] border border-ivory-200 rounded-sm px-2.5 py-1.5 text-xs text-charcoal-800 focus:outline-none focus:border-forest-800"
          >
            <option value="newest">Newest first</option>
            <option value="score-desc">Highest score</option>
            <option value="name-asc">Candidate A–Z</option>
          </select>
        </div>
      </div>

      {/* History Table */}
      {isLoading && historyItems.length === 0 ? (
        <div className="p-10 bg-[#FDFCF8] border border-ivory-200 rounded-sm flex items-center justify-center gap-3 text-sm text-charcoal-600">
          <Loader2 className="w-4 h-4 animate-spin text-forest-800" />
          <span>Loading history records...</span>
        </div>
      ) : filteredAndSortedHistory.length > 0 ? (
        <div className="border-b border-ivory-200">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-ivory-200 text-[10px] font-mono uppercase tracking-[0.12em] text-charcoal-400">
                  <th className="py-3 pr-2 font-medium">Candidate</th>
                  <th className="py-3 px-2 font-medium">Resume Source</th>
                  <th className="py-3 px-2 font-medium">Analyzed</th>
                  <th className="py-3 px-2 font-medium">Score</th>
                  <th className="py-3 px-2 font-medium">Status</th>
                  <th className="py-3 pl-2 text-right font-medium">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-200 text-sm">
                {filteredAndSortedHistory.map((item) => {
                  const isRelevance = item.score_type === 'relevance';
                  return (
                  <tr
                    key={item.id}
                    onClick={() => openHistorySession(item)}
                    className="hover:bg-[#FDFCF8] transition-colors cursor-pointer group"
                  >
                    <td className="py-3.5 pr-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-sm bg-sage-100 text-forest-800 font-mono text-[11px] font-semibold flex items-center justify-center shrink-0">
                          {item.type === 'bulk' ? 'BK' : getInitials(item.candidate_name)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium text-charcoal-900 group-hover:text-forest-800 transition-colors truncate max-w-[155px] xl:max-w-[210px]">
                            {item.candidate_name}
                          </div>
                          <div className="text-xs text-charcoal-500 truncate max-w-[155px] xl:max-w-[210px]">
                            {item.job_title}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-2">
                      <span className="font-mono text-xs text-charcoal-600 truncate block max-w-[125px] xl:max-w-[175px]">
                        {item.file_name}
                      </span>
                    </td>

                    <td className="py-3.5 px-2 whitespace-nowrap">
                      <span className="font-mono text-[11px] text-charcoal-600">{item.date}</span>
                    </td>

                    <td className="py-3.5 px-2 whitespace-nowrap">
                      {isRelevance ? (
                        <div className="flex items-center gap-2">
                          <span className="font-serif text-base text-charcoal-900">
                            Top relevance {item.score}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="font-serif text-xl text-charcoal-900 w-9">
                            {item.score}%
                          </span>
                          <div className="w-12 h-1.5 bg-ivory-200 rounded-full overflow-hidden hidden xl:block">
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
                      )}
                    </td>

                    <td className="py-3.5 px-2 whitespace-nowrap">
                      {isRelevance ? (
                        <span className="text-[10px] font-mono uppercase tracking-[0.08em] px-2 py-0.5 rounded-sm bg-ivory-100 text-charcoal-600 border border-ivory-200">
                          Candidate Pool
                        </span>
                      ) : item.verdict ? (
                        <StatusBadge verdict={item.verdict} size="sm" />
                      ) : (
                        <span className="text-xs text-charcoal-400">Not available</span>
                      )}
                    </td>

                    <td className="py-3.5 pl-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={(e) => handleDeleteItem(e, item.id)}
                          className="p-1 text-charcoal-400 hover:text-rose-700 rounded-sm transition-colors"
                          title="Delete record"
                          aria-label="Delete history record"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-medium text-charcoal-700 group-hover:text-forest-800 inline-flex items-center gap-1">
                          <span>View</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <EmptyState
          title="No History Records Found"
          description={
            searchQuery || filterType !== 'all' || filterVerdict !== 'all'
              ? 'No evaluation matches your current search or filter settings.'
              : 'Analyses you run will appear here so you can revisit candidate reports and pool rankings.'
          }
          actionText={
            searchQuery || filterType !== 'all' || filterVerdict !== 'all'
              ? 'Reset filters'
              : 'Analyze a Resume'
          }
          onAction={() => {
            if (searchQuery || filterType !== 'all' || filterVerdict !== 'all') {
              setSearchQuery('');
              setFilterType('all');
              setFilterVerdict('all');
            } else {
              openAnalyzeWorkspace('individual');
            }
          }}
        />
      )}
    </div>
  );
};
