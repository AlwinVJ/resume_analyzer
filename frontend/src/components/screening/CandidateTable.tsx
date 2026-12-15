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
  CheckSquare,
  Square,
  ArrowRight,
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
  failedList?: { fileName: string; reason: string }[];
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
  failedList,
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
    const q = searchQuery.toLowerCase();
    return (candidates || [])
      .map((c, idx) => ({ c, originalIndex: idx }))
      .filter(({ c }) => {
        const matchesQuery =
          (c.candidate_name || '').toLowerCase().includes(q) ||
          (c.file_name || '').toLowerCase().includes(q) ||
          (c.matched_skills || []).some((s) => (s || '').toLowerCase().includes(q));

        if (isRelevance) return matchesQuery;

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
          const aVal = isRelevance ? (a.relevance ?? a.score ?? 0) : (a.score ?? 0);
          const bVal = isRelevance ? (b.relevance ?? b.score ?? 0) : (b.score ?? 0);
          comp = aVal - bVal;
        } else if (sortField === 'name') {
          comp = (a.candidate_name || '').localeCompare(b.candidate_name || '');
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
    <div className="bg-[#FDFCF8] rounded-sm border border-ivory-200 overflow-hidden">
      {/* Toolbar */}
      <div className="px-4 py-3.5 border-b border-ivory-200 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-ivory-50/60">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-charcoal-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search candidate, file, or skill..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#FDFCF8] border border-ivory-200 rounded-sm text-charcoal-900 placeholder:text-charcoal-400 focus:outline-none focus:border-forest-800 transition-colors"
            />
          </div>

          {!isRelevance && (
            <select
              value={verdictFilter}
              onChange={(e) => setVerdictFilter(e.target.value as 'all' | MatchVerdict)}
              aria-label="Filter by match verdict"
              className="bg-[#FDFCF8] border border-ivory-200 rounded-sm px-2.5 py-1.5 text-xs text-charcoal-800 focus:outline-none focus:border-forest-800"
            >
              <option value="all">All Classifications</option>
              <option value="Strong Match">Strong Match</option>
              <option value="Moderate Match">Moderate Match</option>
              <option value="Weak Match">Weak Match</option>
            </select>
          )}

          {isRelevance && (
            <button
              type="button"
              onClick={() => {
                setSortField('rank');
                setSortOrder('asc');
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border text-xs transition-colors ${
                sortField === 'rank' && sortOrder === 'asc'
                  ? 'bg-forest-800 text-ivory-50 border-forest-800 font-medium'
                  : 'bg-[#FDFCF8] text-charcoal-700 border-ivory-200 hover:bg-ivory-100'
              }`}
            >
              <span>Rank order</span>
            </button>
          )}
        </div>

        {onCompareCandidates && (
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] font-mono text-charcoal-500 hidden sm:inline">
              {selectedIds.length > 0 ? `${selectedIds.length}/3 selected` : 'Select 2–3 to compare'}
            </span>
            <Button
              size="sm"
              variant={selectedIds.length >= 2 ? 'primary' : 'outline'}
              disabled={selectedIds.length < 2}
              onClick={() => onCompareCandidates(selectedCandidates)}
              leftIcon={<GitCompare className="w-3.5 h-3.5" />}
            >
              Compare
            </Button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="border-b border-ivory-200 text-[10px] font-mono uppercase tracking-[0.12em] text-charcoal-400 bg-ivory-50/40">
            {isRelevance ? (
              <tr>
                <th className="py-3 pl-3 pr-2 w-9">
                  <span className="sr-only">Select</span>
                </th>
                <th
                  onClick={() => handleSort('rank')}
                  className="py-3 px-2 w-12 cursor-pointer hover:text-charcoal-800 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Rank</span>
                    {sortField === 'rank' ? (
                      sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-charcoal-300" />
                    )}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('name')}
                  className="py-3 px-2.5 cursor-pointer hover:text-charcoal-800 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Candidate</span>
                    {sortField === 'name' ? (
                      sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-charcoal-300" />
                    )}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('score')}
                  className="py-3 px-2.5 cursor-pointer hover:text-charcoal-800 transition-colors"
                  title={RELEVANCE_TOOLTIP}
                >
                  <div className="flex items-center gap-1">
                    <span>Relevance</span>
                    <Info className="w-3 h-3 text-charcoal-400 shrink-0" />
                    {sortField === 'score' ? (
                      sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-charcoal-300" />
                    )}
                  </div>
                </th>
                <th className="py-3 px-2.5">Skills</th>
                <th className="py-3 px-2.5">Evidence</th>
                <th className="py-3 pl-2.5 pr-3 text-right">Action</th>
              </tr>
            ) : (
              <tr>
                <th className="py-3 pl-3 pr-2 w-9">
                  <span className="sr-only">Select</span>
                </th>
                <th className="py-3 px-2 w-12">Rank</th>
                <th
                  onClick={() => handleSort('name')}
                  className="py-3 px-2.5 cursor-pointer hover:text-charcoal-800 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Candidate</span>
                    {sortField === 'name' ? (
                      sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-charcoal-300" />
                    )}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('score')}
                  className="py-3 px-2.5 cursor-pointer hover:text-charcoal-800 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Match</span>
                    {sortField === 'score' ? (
                      sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-charcoal-300" />
                    )}
                  </div>
                </th>
                <th className="py-3 px-2.5">Skills</th>
                <th
                  onClick={() => handleSort('experience')}
                  className="py-3 px-2.5 cursor-pointer hover:text-charcoal-800 transition-colors"
                >
                  <div className="flex items-center gap-1">
                    <span>Experience</span>
                    {sortField === 'experience' ? (
                      sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-charcoal-300" />
                    )}
                  </div>
                </th>
                <th className="py-3 px-2.5">Assessment</th>
                <th className="py-3 pl-2.5 pr-3 text-right">Report</th>
              </tr>
            )}
          </thead>

          <tbody className="divide-y divide-ivory-200 text-sm text-charcoal-800">
            {filteredAndSortedCandidates.length > 0 ? (
              filteredAndSortedCandidates.map((cand, index) => {
                const isSelected = selectedIds.includes(cand.resume_id);
                const rowError = analysisErrors?.[cand.resume_id];

                if (isRelevance) {
                  const relevanceVal = cand.relevance ?? cand.score;
                  const totalSkillsChecked =
                    cand.matched_skills.length + cand.missing_skills.length;
                  const requiredMissing = cand.missing_required_skills || [];
                  const evidenceList = cand.evidence || [];
                  const isEvidenceExpanded = !!expandedEvidenceIds[cand.resume_id];
                  const isRowAnalyzing = analyzingResumeId === cand.resume_id;
                  const anyRowAnalyzing =
                    analyzingResumeId !== null && analyzingResumeId !== undefined;
                  const rankNum = cand.rank ?? index + 1;

                  return (
                    <React.Fragment key={cand.resume_id}>
                      <tr
                        className={`hover:bg-ivory-50/70 transition-colors ${
                          isSelected ? 'bg-sage-50' : ''
                        }`}
                      >
                        <td className="py-4 pl-3 pr-2 text-center align-top">
                          <button
                            type="button"
                            onClick={() => handleToggleSelect(cand.resume_id)}
                            className="text-charcoal-400 hover:text-forest-800 transition-colors mt-0.5"
                            title="Select for comparison"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-forest-800" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>

                        <td className="py-4 px-2 align-top font-serif text-lg text-charcoal-500">
                          {String(rankNum).padStart(2, '0')}
                        </td>

                        <td className="py-4 px-2.5 align-top">
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onSelectCandidate(cand)}
                              className="font-medium text-charcoal-900 hover:text-forest-800 text-left transition-colors block truncate max-w-[160px]"
                            >
                              {cand.candidate_name}
                            </button>
                            <div className="text-[11px] font-mono text-charcoal-400 truncate max-w-[160px] mt-0.5">
                              {cand.file_name}
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-2.5 align-top" title={RELEVANCE_TOOLTIP}>
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2">
                              <span className="font-serif text-xl text-charcoal-900 w-7">
                                {relevanceVal}
                              </span>
                              <div className="w-14 bg-ivory-200 rounded-full h-1.5 overflow-hidden hidden sm:block">
                                <div
                                  className="h-full rounded-full bg-charcoal-700"
                                  style={{ width: `${Math.min(100, Math.max(0, relevanceVal))}%` }}
                                />
                              </div>
                            </div>
                            {cand.match_result && (
                              <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-charcoal-600">
                                <span className="font-mono">
                                  Analysed: {cand.match_result.final_score} ·
                                </span>
                                <StatusBadge verdict={cand.match_result.verdict} size="sm" />
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="py-4 px-2.5 align-top">
                          <div className="space-y-1.5 max-w-[160px]">
                            <span className="font-mono text-xs text-charcoal-800 block">
                              {cand.matched_skills.length}/{totalSkillsChecked}
                            </span>
                            {requiredMissing.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {requiredMissing.map((skill, idx) => (
                                  <span
                                    key={idx}
                                    className="inline-block text-[10px] font-medium px-1.5 py-0.5 rounded-sm border border-rose-300 text-rose-700 bg-rose-50/50"
                                  >
                                    {skill}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="py-4 px-2.5 align-top max-w-[200px]">
                          {evidenceList.length > 0 ? (
                            <div className="text-xs space-y-1.5">
                              {!isEvidenceExpanded ? (
                                <div className="flex items-center gap-2">
                                  <p className="text-charcoal-600 truncate max-w-[140px]">
                                    {evidenceList[0].text}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleEvidence(cand.resume_id)}
                                    className="text-[11px] font-medium text-forest-800 hover:underline shrink-0"
                                  >
                                    More
                                  </button>
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  {evidenceList.map((ev, evIdx) => (
                                    <div
                                      key={evIdx}
                                      className="p-2.5 rounded-sm bg-ivory-50 border border-ivory-200 text-[11px]"
                                    >
                                      <span className="font-mono font-semibold text-charcoal-500 uppercase text-[10px] block mb-0.5">
                                        {ev.section}
                                      </span>
                                      <p className="text-charcoal-700 leading-relaxed">{ev.text}</p>
                                    </div>
                                  ))}
                                  <button
                                    type="button"
                                    onClick={() => handleToggleEvidence(cand.resume_id)}
                                    className="text-[11px] font-medium text-charcoal-500 hover:text-charcoal-800"
                                  >
                                    Less
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-charcoal-400">Not available</span>
                          )}
                        </td>

                        <td className="py-4 pl-2.5 pr-3 text-right align-top whitespace-nowrap">
                          {cand.match_result ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => onSelectCandidate(cand)}
                              leftIcon={<FileText className="w-3.5 h-3.5 text-forest-800" />}
                              rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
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
                              leftIcon={
                                !isRowAnalyzing ? (
                                  <Sparkles className="w-3.5 h-3.5 text-forest-800" />
                                ) : undefined
                              }
                            >
                              Run full analysis
                            </Button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSelectCandidate(cand)}
                              className="text-xs font-medium text-charcoal-700 hover:text-forest-800 inline-flex items-center gap-1"
                            >
                              <span>View</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>

                      {rowError && (
                        <tr className="bg-rose-50/60">
                          <td colSpan={7} className="px-4 py-2 text-xs text-rose-800">
                            <div className="flex items-center gap-2 pl-10">
                              <AlertCircle className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                              <span>{rowError}</span>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                }

                // Match mode row
                const rankNum = cand.rank ?? index + 1;
                const matchedSkills = cand.matched_skills || [];
                const missingSkills = cand.missing_skills || [];
                const totalSkills = matchedSkills.length + missingSkills.length;

                return (
                  <tr
                    key={cand.resume_id}
                    className={`hover:bg-ivory-50/70 transition-colors ${
                      isSelected ? 'bg-sage-50' : ''
                    }`}
                  >
                    <td className="py-4 pl-3 pr-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleSelect(cand.resume_id)}
                        className="text-charcoal-400 hover:text-forest-800 transition-colors"
                        title="Select for comparison"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-forest-800" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </td>

                    <td className="py-4 px-2 font-serif text-lg text-charcoal-500">
                      {String(rankNum).padStart(2, '0')}
                    </td>

                    <td className="py-4 px-2.5">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectCandidate(cand)}
                          className="font-medium text-charcoal-900 hover:text-forest-800 text-left transition-colors block truncate max-w-[165px]"
                        >
                          {cand.candidate_name || cand.file_name}
                        </button>
                        <div className="text-[11px] font-mono text-charcoal-400 truncate max-w-[165px] mt-0.5">
                          {cand.file_name}
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-2.5">
                      <div className="flex items-center gap-2">
                        <span className="font-serif text-xl text-charcoal-900 w-7">
                          {cand.score ?? 0}
                        </span>
                        <div className="relative w-14 bg-ivory-200 rounded-full h-1.5 overflow-hidden hidden sm:block">
                          <div
                            className={`h-full rounded-full ${
                              (cand.score ?? 0) >= STRONG_MATCH_MIN
                                ? 'bg-forest-800'
                                : (cand.score ?? 0) >= MODERATE_MATCH_MIN
                                ? 'bg-forest-500'
                                : 'bg-terracotta-500'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, cand.score ?? 0))}%` }}
                          />
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-2.5">
                      <span className="font-mono text-xs text-charcoal-800">
                        {matchedSkills.length}/{totalSkills}
                      </span>
                    </td>

                    <td className="py-4 px-2.5 whitespace-nowrap">
                      <div className="text-xs space-y-0.5">
                        {typeof cand.experience_years === 'number' ? (
                          <span className="font-mono text-charcoal-700 block">
                            {formatDuration(Math.round(cand.experience_years * 12))}
                          </span>
                        ) : (
                          <CompatibilityBadge
                            level={cand.experience_compatibility}
                            plainTextIfNull
                            fallbackText="Not evaluated"
                            size="sm"
                          />
                        )}
                      </div>
                    </td>

                    <td className="py-4 px-2.5 whitespace-nowrap">
                      {cand.verdict ? (
                        <StatusBadge verdict={cand.verdict} size="sm" />
                      ) : (
                        <span className="text-charcoal-400 text-xs">Not available</span>
                      )}
                    </td>

                    <td className="py-4 pl-2.5 pr-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectCandidate(cand)}
                        className="text-xs font-medium text-charcoal-700 hover:text-forest-800 inline-flex items-center gap-1 transition-colors"
                      >
                        <span>View</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={isRelevance ? 7 : 8} className="text-center py-8 text-charcoal-500 text-xs">
                  No candidates match the active search or filter criteria.
                </td>
              </tr>
            )}

            {/* Failed files rows in upload batch mode */}
            {failedList &&
              failedList.length > 0 &&
              failedList.map((f, idx) => (
                <tr key={`failed-${idx}`} className="bg-ivory-50/50 text-xs">
                  <td className="py-3.5 px-4 text-center text-charcoal-300">—</td>
                  <td className="py-3.5 px-3 font-mono text-charcoal-400">—</td>
                  <td className="py-3.5 px-4">
                    <span className="font-mono text-charcoal-700 block truncate max-w-[200px]">
                      {f.fileName}
                    </span>
                  </td>
                  <td colSpan={isRelevance ? 2 : 3} className="py-3.5 px-4 text-terracotta-700">
                    {f.reason}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-[0.08em] text-[10px] px-2 py-0.5 rounded-sm bg-rose-50 text-rose-700 border border-rose-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                      Failed
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right text-charcoal-400 font-mono text-[11px]">
                    Unavailable
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {/* Footer Info */}
      <div className="px-4 py-2.5 bg-ivory-50/70 border-t border-ivory-200 flex flex-wrap items-center justify-between gap-2 text-xs text-charcoal-500">
        <span>
          Showing {filteredAndSortedCandidates.length} of {candidates.length} candidates
        </span>
        <span className="font-mono text-[11px] text-charcoal-400">
          {isRelevance
            ? 'Ranked by pre-screen relevance, not a match score.'
            : 'Ranked by candidate match score'}
        </span>
      </div>
    </div>
  );
};
