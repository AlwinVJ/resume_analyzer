import React, { useState, useMemo, useEffect } from 'react';
import { CandidateScreeningResult, MatchVerdict } from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { CompatibilityBadge } from '../common/CompatibilityBadge';
import { Button } from '../common/Button';
import { formatDuration } from '../../utils/experience';
import { STRONG_MATCH_MIN, MODERATE_MATCH_MIN } from '../../utils/verdict';
import {
  Search,
  ArrowUpDown,
  Filter,
  CheckSquare,
  Square,
  ChevronRight,
  GitCompare,
  ArrowUp,
  ArrowDown,
  Info,
  AlertCircle,
  Sparkles,
  FileText,
} from 'lucide-react';

export const RELEVANCE_TOOLTIP =
  'Pre-screen relevance (0–100): 60% semantic similarity + 40% skill coverage. Not the match score; run a full analysis for that.';

export interface CandidateTableProps {
  candidates: CandidateScreeningResult[];
  mode?: 'match' | 'relevance';
  screeningKey?: string | number;
  onSelectCandidate: (candidate: CandidateScreeningResult) => void;
  onCompareCandidates?: (candidates: CandidateScreeningResult[]) => void;
  onRunFullAnalysis?: (candidate: CandidateScreeningResult) => void;
  analyzingResumeId?: string | null;
  analysisErrors?: Record<string, string>;
}

type SortField = 'rank' | 'score' | 'name' | 'experience';
type SortOrder = 'asc' | 'desc';

export const CandidateTable: React.FC<CandidateTableProps> = ({
  candidates,
  mode = 'match',
  screeningKey,
  onSelectCandidate,
  onCompareCandidates,
  onRunFullAnalysis,
  analyzingResumeId,
  analysisErrors,
}) => {
  const isRelevance = mode === 'relevance';

  const [searchQuery, setSearchQuery] = useState('');
  const [verdictFilter, setVerdictFilter] = useState<'all' | MatchVerdict>('all');
  const [sortField, setSortField] = useState<SortField>(isRelevance ? 'rank' : 'score');
  const [sortOrder, setSortOrder] = useState<SortOrder>(isRelevance ? 'asc' : 'desc');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedEvidenceIds, setExpandedEvidenceIds] = useState<Record<string, boolean>>({});

  // Reset to rank order whenever mode changes or a new screeningKey is provided
  useEffect(() => {
    if (isRelevance) {
      setSortField('rank');
      setSortOrder('asc');
    } else {
      setSortField('score');
      setSortOrder('desc');
    }
    setSelectedIds([]);
    setExpandedEvidenceIds({});
    setSearchQuery('');
    setVerdictFilter('all');
  }, [isRelevance, screeningKey]);

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : prev.length < 3 ? [...prev, id] : prev
    );
  };

  const handleToggleEvidence = (id: string) => {
    setExpandedEvidenceIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder(field === 'rank' || field === 'name' ? 'asc' : 'desc');
    }
  };

  const filteredAndSortedCandidates = useMemo(() => {
    return candidates
      .map((c, idx) => ({ c, originalIndex: idx }))
      .filter(({ c }) => {
        const matchesQuery =
          c.candidate_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.file_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.matched_skills.some((s) => s.toLowerCase().includes(searchQuery.toLowerCase()));

        if (isRelevance) {
          return matchesQuery;
        }

        const matchesVerdict = verdictFilter === 'all' || c.verdict === verdictFilter;
        return matchesQuery && matchesVerdict;
      })
      .sort((aObj, bObj) => {
        const a = aObj.c;
        const b = bObj.c;

        if (sortField === 'rank') {
          const aRank = a.rank ?? aObj.originalIndex + 1;
          const bRank = b.rank ?? bObj.originalIndex + 1;
          return sortOrder === 'asc' ? aRank - bRank : bRank - aRank;
        }

        let comp = 0;
        if (sortField === 'score') {
          const aVal = isRelevance ? (a.relevance ?? a.score) : a.score;
          const bVal = isRelevance ? (b.relevance ?? b.score) : b.score;
          comp = aVal - bVal;
        } else if (sortField === 'name') {
          comp = a.candidate_name.localeCompare(b.candidate_name);
        } else if (sortField === 'experience') {
          const aExp = a.experience_years;
          const bExp = b.experience_years;
          if (aExp == null && bExp == null) return 0;
          if (aExp == null) return 1;
          if (bExp == null) return -1;
          return sortOrder === 'asc' ? aExp - bExp : bExp - aExp;
        }
        return sortOrder === 'asc' ? comp : -comp;
      })
      .map(({ c }) => c);
  }, [candidates, isRelevance, searchQuery, verdictFilter, sortField, sortOrder]);

  const selectedCandidates = useMemo(() => {
    return candidates.filter((c) => selectedIds.includes(c.resume_id));
  }, [candidates, selectedIds]);

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Search, Filter and Bulk Compare Toolbar */}
      <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50/50">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search candidate name, file, or skill..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors shadow-2xs"
            />
          </div>

          {/* Verdict Filter (match mode only) */}
          {!isRelevance && (
            <div className="flex items-center gap-1.5 text-xs">
              <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={verdictFilter}
                onChange={(e) => setVerdictFilter(e.target.value as 'all' | MatchVerdict)}
                className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs"
              >
                <option value="all">All Verdicts</option>
                <option value="Strong Match">Strong Match</option>
                <option value="Moderate Match">Moderate Match</option>
                <option value="Weak Match">Weak Match</option>
              </select>
            </div>
          )}

          {/* Rank sort option in relevance mode */}
          {isRelevance && (
            <button
              type="button"
              onClick={() => {
                setSortField('rank');
                setSortOrder('asc');
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                sortField === 'rank' && sortOrder === 'asc'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <span>Rank</span>
            </button>
          )}
        </div>

        {/* Comparison CTA */}
        {onCompareCandidates && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 hidden sm:inline">
              {selectedIds.length > 0 ? `${selectedIds.length} of 3 selected` : 'Select 2-3 to compare'}
            </span>
            <Button
              size="sm"
              variant={selectedIds.length >= 2 ? 'primary' : 'outline'}
              disabled={selectedIds.length < 2}
              onClick={() => onCompareCandidates(selectedCandidates)}
              leftIcon={<GitCompare className="w-3.5 h-3.5" />}
            >
              Compare Side-by-Side
            </Button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="bg-slate-50 text-slate-500 font-semibold uppercase tracking-wider text-[11px] border-b border-slate-200">
            {isRelevance ? (
              <tr>
                <th className="py-3 px-4 w-10">
                  <span className="sr-only">Select</span>
                </th>
                <th
                  onClick={() => handleSort('rank')}
                  className="py-3 px-3 w-14 cursor-pointer hover:text-slate-800 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>#</span>
                    {sortField === 'rank' ? (
                      sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-300" />
                    )}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('name')}
                  className="py-3 px-4 cursor-pointer hover:text-slate-800 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Candidate</span>
                    {sortField === 'name' ? (
                      sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-300" />
                    )}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('score')}
                  className="py-3 px-4 cursor-pointer hover:text-slate-800 transition-colors"
                  title={RELEVANCE_TOOLTIP}
                >
                  <div className="flex items-center gap-1">
                    <span>Relevance</span>
                    <Info className="w-3 h-3 text-slate-400 shrink-0" />
                    {sortField === 'score' ? (
                      sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-300" />
                    )}
                  </div>
                </th>
                <th className="py-3 px-4">Skills</th>
                <th className="py-3 px-4">Evidence</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            ) : (
              <tr>
                <th className="py-3 px-4 w-10">
                  <span className="sr-only">Select</span>
                </th>
                <th
                  onClick={() => handleSort('name')}
                  className="py-3 px-4 cursor-pointer hover:text-slate-800 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Candidate & File</span>
                    {sortField === 'name' ? (
                      sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-300" />
                    )}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('score')}
                  className="py-3 px-4 cursor-pointer hover:text-slate-800 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Match Score</span>
                    {sortField === 'score' ? (
                      sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-300" />
                    )}
                  </div>
                </th>
                <th className="py-3 px-4">Classification</th>
                <th className="py-3 px-4">Skills Overlap</th>
                <th
                  onClick={() => handleSort('experience')}
                  className="py-3 px-4 cursor-pointer hover:text-slate-800 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Experience</span>
                    {sortField === 'experience' ? (
                      sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-300" />
                    )}
                  </div>
                </th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            )}
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {filteredAndSortedCandidates.length > 0 ? (
              filteredAndSortedCandidates.map((cand, index) => {
                const isSelected = selectedIds.includes(cand.resume_id);
                const rowError = analysisErrors?.[cand.resume_id];

                if (isRelevance) {
                  const relevanceVal = cand.relevance ?? cand.score;
                  const totalSkillsChecked = cand.matched_skills.length + cand.missing_skills.length;
                  const requiredMissing = cand.missing_required_skills || [];
                  const evidenceList = cand.evidence || [];
                  const isEvidenceExpanded = !!expandedEvidenceIds[cand.resume_id];
                  const isRowAnalyzing = analyzingResumeId === cand.resume_id;
                  const anyRowAnalyzing = analyzingResumeId !== null && analyzingResumeId !== undefined;

                  return (
                    <React.Fragment key={cand.resume_id}>
                      <tr
                        className={`hover:bg-slate-50/70 transition-colors ${
                          isSelected ? 'bg-emerald-50/30' : ''
                        }`}
                      >
                        {/* Checkbox */}
                        <td className="py-3.5 px-4 text-center align-top">
                          <button
                            type="button"
                            onClick={() => handleToggleSelect(cand.resume_id)}
                            className="text-slate-400 hover:text-emerald-600 transition-colors mt-0.5"
                            title="Select for comparison"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>

                        {/* # Rank */}
                        <td className="py-3.5 px-3 align-top font-mono text-xs font-semibold text-slate-500">
                          {cand.rank ?? index + 1}
                        </td>

                        {/* Candidate & File */}
                        <td className="py-3.5 px-4 align-top">
                          <div className="flex items-start gap-2.5">
                            <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 font-semibold text-xs shrink-0 mt-0.5">
                              {cand.candidate_name.charAt(0)}
                            </div>
                            <div className="min-w-0">
                              <div
                                className="font-semibold text-slate-900 hover:text-emerald-600 cursor-pointer transition-colors"
                                onClick={() => onSelectCandidate(cand)}
                              >
                                {cand.candidate_name}
                              </div>
                              <div className="text-[11px] font-mono text-slate-400 truncate max-w-[180px]">
                                {cand.file_name}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Relevance + Optional Analysed line */}
                        <td className="py-3.5 px-4 align-top" title={RELEVANCE_TOOLTIP}>
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2">
                              <div className="w-16 bg-slate-100 rounded-full h-2 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-slate-600"
                                  style={{ width: `${Math.min(100, Math.max(0, relevanceVal))}%` }}
                                />
                              </div>
                              <span className="font-bold text-slate-900 font-mono">
                                {relevanceVal}
                              </span>
                            </div>
                            {cand.match_result && (
                              <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-slate-600">
                                <span className="font-medium">
                                  Analysed: {cand.match_result.final_score} ·
                                </span>
                                <StatusBadge verdict={cand.match_result.verdict} size="sm" />
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Skills */}
                        <td className="py-3.5 px-4 align-top">
                          <div className="space-y-1.5 max-w-[220px]">
                            <span className="text-xs font-medium text-slate-800 block">
                              {cand.matched_skills.length} of {totalSkillsChecked}
                            </span>
                            {requiredMissing.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {requiredMissing.map((skill, idx) => (
                                  <span
                                    key={idx}
                                    className="inline-block text-[10px] font-medium px-1.5 py-0.5 rounded border border-rose-300 text-rose-700 bg-white"
                                  >
                                    {skill}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Evidence */}
                        <td className="py-3.5 px-4 align-top max-w-[260px]">
                          {evidenceList.length > 0 ? (
                            <div className="text-xs space-y-1.5">
                              {!isEvidenceExpanded ? (
                                <div className="flex items-center gap-2">
                                  <p className="text-slate-600 truncate max-w-[200px]">
                                    {evidenceList[0].text}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleEvidence(cand.resume_id)}
                                    className="text-[11px] font-medium text-emerald-700 hover:text-emerald-800 shrink-0"
                                  >
                                    More
                                  </button>
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  {evidenceList.map((ev, evIdx) => (
                                    <div
                                      key={evIdx}
                                      className="p-2 rounded-lg bg-slate-50 border border-slate-200/70 text-[11px]"
                                    >
                                      <span className="font-mono font-semibold text-slate-500 uppercase text-[10px] block mb-0.5">
                                        {ev.section}
                                      </span>
                                      <p className="text-slate-700 leading-relaxed">{ev.text}</p>
                                    </div>
                                  ))}
                                  <button
                                    type="button"
                                    onClick={() => handleToggleEvidence(cand.resume_id)}
                                    className="text-[11px] font-medium text-slate-500 hover:text-slate-700"
                                  >
                                    Less
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Not available</span>
                          )}
                        </td>

                        {/* Action */}
                        <td className="py-3.5 px-4 text-right align-top">
                          {cand.match_result ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => onSelectCandidate(cand)}
                              leftIcon={<FileText className="w-3.5 h-3.5 text-emerald-600" />}
                              rightIcon={<ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                            >
                              View analysis
                            </Button>
                          ) : onRunFullAnalysis ? (
                            <Button
                              variant="outline"
                              size="sm"
                              isLoading={isRowAnalyzing}
                              disabled={anyRowAnalyzing}
                              onClick={() => onRunFullAnalysis(cand)}
                              leftIcon={!isRowAnalyzing ? <Sparkles className="w-3.5 h-3.5 text-emerald-600" /> : undefined}
                            >
                              Run full analysis
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => onSelectCandidate(cand)}
                              rightIcon={<ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                            >
                              Details
                            </Button>
                          )}
                        </td>
                      </tr>

                      {rowError && (
                        <tr className="bg-rose-50/40">
                          <td colSpan={7} className="px-4 py-2 text-xs text-rose-700">
                            <div className="flex items-center gap-2 pl-10">
                              <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                              <span>{rowError}</span>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                }

                // Match mode row
                return (
                  <tr
                    key={cand.resume_id}
                    className={`hover:bg-slate-50/70 transition-colors ${
                      isSelected ? 'bg-emerald-50/30' : ''
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="py-3.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleSelect(cand.resume_id)}
                        className="text-slate-400 hover:text-emerald-600 transition-colors"
                        title="Select for comparison"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </td>

                    {/* Candidate Name & File */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-start gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 font-semibold text-xs shrink-0 mt-0.5">
                          {cand.candidate_name.charAt(0)}
                        </div>
                        <div>
                          <div
                            className="font-semibold text-slate-900 hover:text-emerald-600 cursor-pointer transition-colors"
                            onClick={() => onSelectCandidate(cand)}
                          >
                            {cand.candidate_name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 truncate max-w-xs">
                            {cand.file_name}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Match Score */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <div className="w-12 bg-slate-100 rounded-full h-2 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              cand.score >= STRONG_MATCH_MIN
                                ? 'bg-emerald-500'
                                : cand.score >= MODERATE_MATCH_MIN
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                            style={{ width: `${cand.score}%` }}
                          />
                        </div>
                        <span className="font-bold text-slate-900 font-mono">{cand.score}%</span>
                      </div>
                    </td>

                    {/* Classification */}
                    <td className="py-3.5 px-4">
                      {cand.verdict ? (
                        <StatusBadge verdict={cand.verdict} size="sm" />
                      ) : (
                        <span className="text-slate-400 text-xs">Not available</span>
                      )}
                    </td>

                    {/* Skills Overlap */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 flex-wrap max-w-xs">
                        <span className="font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded text-[11px] border border-emerald-200/60">
                          {cand.matched_skills.length} matched
                        </span>
                        {cand.missing_skills.length > 0 && (
                          <span className="text-slate-500 text-[11px]">
                            ({cand.missing_skills.length} missing)
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Experience */}
                    <td className="py-3.5 px-4">
                      <div className="text-xs space-y-0.5">
                        <div>
                          <CompatibilityBadge
                            level={cand.experience_compatibility}
                            plainTextIfNull
                            fallbackText="Not evaluated"
                            size="sm"
                          />
                        </div>
                        {typeof cand.experience_years === 'number' && (
                          <span className="text-slate-400 block text-[10px]">
                            {formatDuration(Math.round(cand.experience_years * 12))}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Action */}
                    <td className="py-3.5 px-4 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onSelectCandidate(cand)}
                        rightIcon={<ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                        className="hover:bg-slate-200/60"
                      >
                        Details
                      </Button>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={7} className="text-center py-8 text-slate-400 text-xs">
                  No candidates match the filter or search criteria.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Footer Info */}
      <div className="p-3 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <span>
          Showing {filteredAndSortedCandidates.length} of {candidates.length} candidates
        </span>
        <span className="text-slate-400">
          {isRelevance ? 'Ranked by pre-screen relevance, not a match score.' : 'Ranked by candidate match score'}
        </span>
      </div>
    </div>
  );
};
