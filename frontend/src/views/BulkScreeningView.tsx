import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { screeningApi } from '../services/api/screeningApi';
import { resumeApi } from '../services/api/resumeApi';
import { analysisApi } from '../services/api/analysisApi';
import { historyApi } from '../services/api/historyApi';
import {
  CandidateScreeningResult,
  ApiError,
  MatchResult,
  PoolResponse,
} from '../types';
import { CandidateTable } from '../components/screening/CandidateTable';
import { CandidateCard } from '../components/screening/CandidateCard';
import { CandidateCompareModal } from '../components/screening/CandidateCompareModal';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { ErrorAlert } from '../components/common/ErrorAlert';
import { EmptyState } from '../components/common/EmptyState';
import { CircularProgress } from '../components/common/CircularProgress';
import { ElapsedTime } from '../components/common/ElapsedTime';
import { verdictForScore } from '../utils/verdict';
import { monthsFromResult } from '../utils/experience';
import {
  UploadCloud,
  X,
  Users,
  ArrowRight,
  Database,
  List,
  LayoutGrid,
  Loader2,
  AlertCircle,
  AlertTriangle,
  RotateCcw,
  Plus,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Info,
} from 'lucide-react';

export const BULK_ANALYZE_CONCURRENCY = 1;

interface FileBatchItem {
  file: File;
  status: 'waiting' | 'analyzing' | 'done' | 'failed';
  error?: string;
  result?: MatchResult;
}

interface PoolUploadStatus {
  fileName: string;
  status: 'uploading' | 'added' | 'already_in_pool' | 'error';
  message: string;
}

export const BulkScreeningView: React.FC = () => {
  const {
    navigateToCandidateDetail,
    activeScreeningSession,
    setActiveScreeningSession,
    attachMatchResultToCandidate,
  } = useApp();

  const [files, setFiles] = useState<File[]>([]);
  const [usePreIndexedCorpus, setUsePreIndexedCorpus] = useState<boolean>(
    activeScreeningSession?.mode === 'upload' ? false : true
  );
  const [jobDescription, setJobDescription] = useState<string>(
    activeScreeningSession?.jobDescription || ''
  );
  const [topN, setTopN] = useState<number>(10);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [candidatesToCompare, setCandidatesToCompare] = useState<CandidateScreeningResult[]>([]);
  const [screeningRunKey, setScreeningRunKey] = useState<number>(0);

  // Pool state
  const [poolInfo, setPoolInfo] = useState<PoolResponse | null>(null);
  const [poolLoading, setPoolLoading] = useState<boolean>(false);
  const [poolError, setPoolError] = useState<string | null>(null);
  const [showUnreadablePoolFiles, setShowUnreadablePoolFiles] = useState<boolean>(false);
  const [isPoolUploading, setIsPoolUploading] = useState<boolean>(false);
  const [poolUploadStatuses, setPoolUploadStatuses] = useState<PoolUploadStatus[]>([]);

  // Per-row full analysis state (pool mode)
  const [analyzingResumeId, setAnalyzingResumeId] = useState<string | null>(null);
  const [analysisErrors, setAnalysisErrors] = useState<Record<string, string>>({});

  // Upload Files batch progress state
  const [batchItems, setBatchItems] = useState<FileBatchItem[]>([]);
  const [failedList, setFailedList] = useState<{ fileName: string; reason: string }[]>(
    activeScreeningSession?.failedList || []
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const poolFileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const poolAbortControllerRef = useRef<AbortController | null>(null);

  const fetchPool = useCallback(async () => {
    setPoolLoading(true);
    setPoolError(null);
    try {
      const data = await resumeApi.listPool();
      setPoolInfo(data);
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      setPoolError(apiErr.message || 'Unable to load candidate pool.');
    } finally {
      setPoolLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPool();
  }, [fetchPool]);

  // Clean up any in-flight requests on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (poolAbortControllerRef.current) {
        poolAbortControllerRef.current.abort();
      }
    };
  }, []);

  const candidates = activeScreeningSession?.candidates || [];
  const screeningMeta = activeScreeningSession?.screeningMeta || null;
  const resultsMode: 'match' | 'relevance' =
    activeScreeningSession?.mode === 'pool' ? 'relevance' : 'match';

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files);
      setFiles((prev) => [...prev, ...newFiles]);
    }
  };

  const handleRemoveFile = (index: number) => {
    if (isLoading) return;
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handlePoolFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;

    const selectedFiles = Array.from(e.target.files);
    e.target.value = '';

    const controller = new AbortController();
    poolAbortControllerRef.current = controller;

    setIsPoolUploading(true);
    const initialStatuses: PoolUploadStatus[] = selectedFiles.map((file) => {
      const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
      const sizeOk = file.size <= 10 * 1024 * 1024;
      if (!isPdf) {
        return {
          fileName: file.name,
          status: 'error',
          message: 'This file format is not supported. Please upload a valid PDF document.',
        };
      }
      if (!sizeOk) {
        return {
          fileName: file.name,
          status: 'error',
          message: 'The uploaded file exceeds the 10MB limit.',
        };
      }
      return {
        fileName: file.name,
        status: 'uploading',
        message: 'Uploading...',
      };
    });
    setPoolUploadStatuses(initialStatuses);

    try {
      for (let i = 0; i < selectedFiles.length; i++) {
        if (controller.signal.aborted) break;
        if (initialStatuses[i].status === 'error') continue;

        const file = selectedFiles[i];
        try {
          const res = await resumeApi.uploadToPool(file, controller.signal);
          if (controller.signal.aborted) break;

          setPoolUploadStatuses((prev) =>
            prev.map((item, idx) =>
              idx === i
                ? {
                    fileName: file.name,
                    status: res.already_in_pool ? 'already_in_pool' : 'added',
                    message: res.already_in_pool ? 'Already in pool' : 'Added',
                  }
                : item
            )
          );
          await fetchPool();
        } catch (err: unknown) {
          if (controller.signal.aborted) break;
          const apiErr = err as ApiError;
          setPoolUploadStatuses((prev) =>
            prev.map((item, idx) =>
              idx === i
                ? {
                    fileName: file.name,
                    status: 'error',
                    message: apiErr.message || 'Could not upload file to pool.',
                  }
                : item
            )
          );
        }
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsPoolUploading(false);
      }
    }
  };

  const handleStartScreening = async () => {
    if (!jobDescription.trim()) {
      setError({ message: 'Please provide a valid job description before continuing.' });
      return;
    }
    if (jobDescription.trim().length < 50) {
      setError({
        message: 'The job description is too short. Please provide a more complete job description.',
      });
      return;
    }

    if (!usePreIndexedCorpus && files.length === 0) {
      setError({
        message: 'Please upload at least one PDF resume to screen or select the indexed candidate pool.',
      });
      return;
    }

    setError(null);
    setFailedList([]);
    setAnalysisErrors({});
    setIsLoading(true);

    if (usePreIndexedCorpus) {
      // Candidate Pool: POST /screen
      try {
        const result = await screeningApi.screen(jobDescription, topN);
        const historyId = result.candidates.length > 0 ? `screening-${Date.now()}` : null;

        setScreeningRunKey((k) => k + 1);
        setActiveScreeningSession({
          mode: 'pool',
          candidates: result.candidates,
          screeningMeta: {
            job_title: result.job_title,
            total_candidates: result.total_candidates,
            returned: result.returned,
            skill_source: result.skill_source,
            jd_skills: result.jd_skills,
            warnings: result.warnings,
          },
          historyId,
          jobDescription,
        });

        if (result.candidates.length > 0 && historyId) {
          const topRelevance = result.candidates[0].relevance ?? result.candidates[0].score;
          try {
            await historyApi.saveHistoryItem({
              id: historyId,
              candidate_name: `${result.candidates.length} Candidates Ranked`,
              file_name: `Candidate Pool (Top ${result.returned} of ${result.total_candidates})`,
              job_title: result.job_title || 'Candidate Pool Screening',
              score: topRelevance,
              score_type: 'relevance',
              date: new Date().toISOString().replace('T', ' ').substring(0, 16),
              type: 'bulk',
              candidates: result.candidates,
              job_description_snippet: jobDescription.trim().slice(0, 160),
              job_description: jobDescription,
              total_candidates: result.total_candidates,
              returned: result.returned,
              skill_source: result.skill_source,
              jd_skills: result.jd_skills,
              warnings: result.warnings,
              schema_version: 3,
            });
          } catch (saveErr) {
            console.warn('Failed to save screening history record:', saveErr);
          }
        }
      } catch (err: unknown) {
        const apiErr = err as ApiError;
        setError({
          message: apiErr.message || 'Candidate screening is temporarily unavailable. Please try again later.',
          status: apiErr.status,
        });
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // "Upload Files" mode: sequential per-file POST /analyze
    const controller = new AbortController();
    abortControllerRef.current = controller;

    // Pre-flight file validation
    const initialBatch: FileBatchItem[] = files.map((file) => {
      const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
      const sizeOk = file.size <= 10 * 1024 * 1024;

      if (!isPdf) {
        return {
          file,
          status: 'failed',
          error: 'This file format is not supported. Please upload a valid PDF document.',
        };
      }
      if (!sizeOk) {
        return {
          file,
          status: 'failed',
          error: 'The uploaded file exceeds the 10MB limit.',
        };
      }
      return {
        file,
        status: 'waiting',
      };
    });

    setBatchItems(initialBatch);

    const successfulCandidates: CandidateScreeningResult[] = [];
    const localFailedList: { fileName: string; reason: string }[] = [];

    initialBatch.forEach((item) => {
      if (item.status === 'failed') {
        localFailedList.push({
          fileName: item.file.name,
          reason: item.error || 'Invalid file format',
        });
      }
    });

    try {
      for (let i = 0; i < initialBatch.length; i++) {
        if (controller.signal.aborted) break;

        const currentItem = initialBatch[i];
        if (currentItem.status === 'failed') continue;

        setBatchItems((prev) =>
          prev.map((item, idx) => (idx === i ? { ...item, status: 'analyzing' } : item))
        );

        try {
          const result = await analysisApi.analyze({
            file: currentItem.file,
            job_description: jobDescription,
            signal: controller.signal,
          });

          if (controller.signal.aborted) break;

          setBatchItems((prev) =>
            prev.map((item, idx) => (idx === i ? { ...item, status: 'done', result } : item))
          );

          const candidateName =
            result.candidate_name ||
            currentItem.file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
          const expMonths = monthsFromResult(result);

          successfulCandidates.push({
            resume_id: `upload-${i}-${currentItem.file.name}`,
            file_name: currentItem.file.name,
            candidate_name: candidateName,
            score: result.final_score,
            score_type: 'match',
            verdict: result.verdict,
            matched_skills: result.skill_gap?.matched_skills || [],
            missing_skills: result.skill_gap?.missing_skills?.map((s) => s.skill) || [],
            experience_years: expMonths !== null ? expMonths / 12 : null,
            experience_compatibility: result.experience?.compatibility ?? null,
            education_compatibility: result.education?.compatibility ?? null,
            match_result: result,
          });
        } catch (err: unknown) {
          if (controller.signal.aborted) break;

          const apiErr = err as ApiError;
          const reason = apiErr.message || 'Analysis could not be completed for this file.';
          localFailedList.push({ fileName: currentItem.file.name, reason });

          setBatchItems((prev) =>
            prev.map((item, idx) =>
              idx === i ? { ...item, status: 'failed', error: reason } : item
            )
          );
        }
      }

      if (controller.signal.aborted) {
        return;
      }

      setFailedList(localFailedList);
      successfulCandidates.sort((a, b) => b.score - a.score);

      const historyId = successfulCandidates.length > 0 ? `screening-${Date.now()}` : null;
      setScreeningRunKey((k) => k + 1);
      setActiveScreeningSession({
        mode: 'upload',
        candidates: successfulCandidates,
        screeningMeta: null,
        failedList: localFailedList,
        historyId,
        jobDescription,
      });

      if (successfulCandidates.length === 0 && localFailedList.length > 0) {
        setError({
          message: `All ${localFailedList.length} uploaded resumes could not be analyzed. Please check the files and try again.`,
        });
      } else if (successfulCandidates.length > 0 && historyId) {
        const avgScore = Math.round(
          successfulCandidates.reduce((acc, c) => acc + c.score, 0) / successfulCandidates.length
        );

        try {
          await historyApi.saveHistoryItem({
            id: historyId,
            candidate_name: `${successfulCandidates.length} Candidates Screened`,
            file_name: `Screening Batch (${successfulCandidates.length} candidates)`,
            job_title: 'Bulk Role Evaluation',
            score: avgScore,
            score_type: 'match',
            verdict: verdictForScore(avgScore),
            date: new Date().toISOString().replace('T', ' ').substring(0, 16),
            type: 'bulk',
            candidates: successfulCandidates,
            job_description_snippet: jobDescription.trim().slice(0, 160),
            schema_version: 2,
          });
        } catch (saveErr) {
          console.warn('Failed to save screening history record:', saveErr);
        }
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleRunFullAnalysis = async (candidate: CandidateScreeningResult) => {
    if (analyzingResumeId) return;

    const targetJd = activeScreeningSession?.jobDescription || jobDescription;
    if (!targetJd.trim()) return;

    setAnalyzingResumeId(candidate.resume_id);
    setAnalysisErrors((prev) => {
      const next = { ...prev };
      delete next[candidate.resume_id];
      return next;
    });

    try {
      const result = await analysisApi.analyze({
        resume_id: candidate.resume_id,
        job_description: targetJd,
      });
      attachMatchResultToCandidate(candidate.resume_id, result, false);
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      setAnalysisErrors((prev) => ({
        ...prev,
        [candidate.resume_id]:
          apiErr.message || 'Full analysis could not be completed for this candidate.',
      }));
    } finally {
      setAnalyzingResumeId(null);
    }
  };

  const handleOpenCandidate = (candidate: CandidateScreeningResult) => {
    navigateToCandidateDetail(candidate, candidate.match_result, 'screening');
  };

  const handleOpenCompare = (selected: CandidateScreeningResult[]) => {
    setCandidatesToCompare(selected);
    setCompareModalOpen(true);
  };

  // Compute live counts for circular progress (upload mode)
  const doneCount = batchItems.filter((i) => i.status === 'done').length;
  const failedCount = batchItems.filter((i) => i.status === 'failed').length;
  const processedCount = doneCount + failedCount;
  const waitingCount = batchItems.filter((i) => i.status === 'waiting').length;
  const inFlightItem = batchItems.find((i) => i.status === 'analyzing');

  const unreadablePoolResumes = (poolInfo?.resumes || []).filter((r) => r.status !== 'ok');

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Bulk Candidate Screening
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Rank candidates in the pool by relevance or run multi-file analysis against a target job description.
          </p>
        </div>

        {(candidates.length > 0 || screeningMeta !== null) && (
          <div className="flex items-center gap-2">
            {candidates.length > 0 && (
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs shadow-2xs">
                <button
                  onClick={() => setViewMode('table')}
                  className={`p-1.5 rounded-md ${
                    viewMode === 'table'
                      ? 'bg-slate-100 text-slate-900 font-semibold'
                      : 'text-slate-400'
                  }`}
                  title="Table View"
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setViewMode('cards')}
                  className={`p-1.5 rounded-md ${
                    viewMode === 'cards'
                      ? 'bg-slate-100 text-slate-900 font-semibold'
                      : 'text-slate-400'
                  }`}
                  title="Cards View"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </div>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setActiveScreeningSession(null);
                setFailedList([]);
                setBatchItems([]);
                setAnalysisErrors({});
              }}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
            >
              New Screening
            </Button>
          </div>
        )}
      </div>

      {/* Error alert */}
      {error && (
        <ErrorAlert
          title="Screening Request Failed"
          message={error.message}
          onDismiss={() => setError(null)}
          onRetry={handleStartScreening}
        />
      )}

      {/* Loading State Indicators */}
      {isLoading &&
        (usePreIndexedCorpus ? (
          /* Candidate Pool Indeterminate Loader */
          <Card className="p-8 border-emerald-200 bg-emerald-50/20 text-center">
            <div className="flex flex-col items-center justify-center">
              <Loader2 className="w-8 h-8 text-emerald-600 animate-spin mb-3" />
              <h3 className="text-sm font-semibold text-slate-900">
                Screening & Ranking Candidate Pool...
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm leading-relaxed">
                Ranking all resumes in the pool against your job description. Please wait while results are processed.
              </p>
              <ElapsedTime prefix="Screening candidate pool" />
            </div>
          </Card>
        ) : (
          /* File Upload Circular Progress Ring */
          <Card className="p-6 border-emerald-200 bg-emerald-50/20">
            <div className="flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-8">
              <CircularProgress
                completed={processedCount}
                total={batchItems.length}
                failed={failedCount}
              />
              <div className="space-y-1.5 text-center sm:text-left text-xs" aria-live="polite">
                <div className="font-semibold text-slate-900 text-sm">
                  Screening Uploaded Resumes
                </div>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs">
                  <span className="text-emerald-700 font-medium">✓ {doneCount} analyzed</span>
                  {failedCount > 0 && (
                    <span className="text-rose-600 font-medium">· ✗ {failedCount} failed</span>
                  )}
                  {waitingCount > 0 && (
                    <span className="text-slate-400">· {waitingCount} waiting</span>
                  )}
                </div>
                {inFlightItem && (
                  <div className="text-slate-600 truncate max-w-xs font-mono text-[11px] pt-1">
                    Analyzing:{' '}
                    <span className="font-semibold text-slate-800">{inFlightItem.file.name}</span>
                  </div>
                )}
              </div>
            </div>
          </Card>
        ))}

      {/* Top Input Form (Upload/Pool + JD) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Resume Source Section (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <Card
            title={
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-600" />
                <span>Candidate Sources</span>
              </div>
            }
            subtitle="Choose between existing candidate pool or upload a new batch"
          >
            <div className="space-y-4">
              {/* Source Mode Selector */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg text-xs font-medium">
                <button
                  type="button"
                  disabled={isLoading || isPoolUploading}
                  onClick={() => setUsePreIndexedCorpus(true)}
                  className={`py-2 px-3 rounded-md transition-all flex items-center justify-center gap-1.5 ${
                    usePreIndexedCorpus
                      ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  } ${isLoading || isPoolUploading ? 'opacity-60 cursor-not-allowed' : ''}`}
                >
                  <Database className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Candidate Pool</span>
                </button>
                <button
                  type="button"
                  disabled={isLoading || isPoolUploading}
                  onClick={() => setUsePreIndexedCorpus(false)}
                  className={`py-2 px-3 rounded-md transition-all flex items-center justify-center gap-1.5 ${
                    !usePreIndexedCorpus
                      ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  } ${isLoading || isPoolUploading ? 'opacity-60 cursor-not-allowed' : ''}`}
                >
                  <UploadCloud className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Upload Files</span>
                </button>
              </div>

              {usePreIndexedCorpus ? (
                <div className="space-y-3">
                  <div className="p-4 rounded-xl border border-emerald-100 bg-emerald-50/40 text-xs text-slate-700 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-semibold text-emerald-950">
                        <Database className="w-4 h-4 text-emerald-600 shrink-0" />
                        {poolLoading && !poolInfo ? (
                          <span>Loading candidate pool...</span>
                        ) : poolInfo ? (
                          <span>
                            {poolInfo.total} {poolInfo.total === 1 ? 'resume' : 'resumes'} in the pool
                          </span>
                        ) : (
                          <span>Candidate Pool</span>
                        )}
                      </div>
                    </div>

                    {poolError && (
                      <div className="text-[11px] text-rose-700 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{poolError}</span>
                      </div>
                    )}

                    {unreadablePoolResumes.length > 0 && (
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => setShowUnreadablePoolFiles((prev) => !prev)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 hover:text-amber-950"
                        >
                          <span>· {unreadablePoolResumes.length} could not be read</span>
                          {showUnreadablePoolFiles ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>

                        {showUnreadablePoolFiles && (
                          <div className="mt-1 space-y-1.5 max-h-32 overflow-y-auto bg-white/80 p-2.5 rounded-lg border border-amber-200/70">
                            {unreadablePoolResumes.map((r) => (
                              <div key={r.resume_id} className="text-[11px] space-y-0.5">
                                <span className="font-mono font-medium text-slate-800 block truncate">
                                  {r.file_name}
                                </span>
                                <span className="text-amber-800 block">
                                  {r.error || r.status}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <p className="text-slate-600 leading-relaxed">
                      Ranks every readable resume in the pool by relevance (60% semantic similarity + 40% skill coverage).
                    </p>

                    <div className="pt-1 flex items-center gap-2">
                      <input
                        type="file"
                        ref={poolFileInputRef}
                        multiple
                        accept=".pdf,application/pdf"
                        onChange={handlePoolFilesSelected}
                        disabled={isLoading || isPoolUploading}
                        className="hidden"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        isLoading={isPoolUploading}
                        disabled={isLoading || isPoolUploading}
                        onClick={() => poolFileInputRef.current?.click()}
                        leftIcon={!isPoolUploading ? <Plus className="w-3.5 h-3.5 text-emerald-600" /> : undefined}
                        className="bg-white"
                      >
                        Add resumes to pool
                      </Button>
                    </div>
                  </div>

                  {/* Pool upload feedback list */}
                  {poolUploadStatuses.length > 0 && (
                    <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1.5 text-xs max-h-36 overflow-y-auto">
                      {poolUploadStatuses.map((item, idx) => (
                        <div
                          key={`${item.fileName}-${idx}`}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="font-mono text-slate-700 truncate max-w-[170px]">
                            {item.fileName}
                          </span>
                          <span
                            className={`font-medium flex items-center gap-1 shrink-0 ${
                              item.status === 'added'
                                ? 'text-emerald-700'
                                : item.status === 'already_in_pool'
                                ? 'text-slate-600'
                                : item.status === 'error'
                                ? 'text-rose-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {item.status === 'added' && <CheckCircle2 className="w-3 h-3" />}
                            {item.status === 'already_in_pool' && <Info className="w-3 h-3" />}
                            {item.status === 'error' && <AlertCircle className="w-3 h-3" />}
                            {item.status === 'uploading' && <Loader2 className="w-3 h-3 animate-spin" />}
                            <span className="max-w-[160px] truncate" title={item.message}>
                              {item.message}
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <input
                    type="file"
                    ref={fileInputRef}
                    multiple
                    accept=".pdf,application/pdf"
                    onChange={handleFileChange}
                    disabled={isLoading}
                    className="hidden"
                  />
                  <div
                    onClick={() => {
                      if (!isLoading) fileInputRef.current?.click();
                    }}
                    className={`border-2 border-dashed border-slate-300 rounded-xl p-6 flex flex-col items-center justify-center text-center transition-colors ${
                      isLoading
                        ? 'opacity-60 cursor-not-allowed bg-slate-100/50'
                        : 'hover:border-slate-400 cursor-pointer bg-slate-50/50'
                    }`}
                  >
                    <UploadCloud className="w-6 h-6 text-indigo-600 mb-2" />
                    <span className="text-xs font-semibold text-slate-800">
                      Upload multiple PDF resumes
                    </span>
                    <span className="text-[11px] text-slate-400 mt-0.5">
                      Drag & drop or click to browse
                    </span>
                  </div>

                  {files.length > 0 && (
                    <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                      {files.map((f, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                        >
                          <span className="truncate max-w-[200px] text-slate-700 font-mono">
                            {f.name}
                          </span>
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() => handleRemoveFile(i)}
                            className={`p-0.5 text-slate-400 hover:text-rose-600 ${
                              isLoading ? 'opacity-40 cursor-not-allowed' : ''
                            }`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Right: Job Description Input (7 cols) */}
        <div className="lg:col-span-7">
          <Card
            title="Target Job Description"
            subtitle="Paste target job requirements for ranking"
          >
            <div className="space-y-3">
              <textarea
                rows={7}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                disabled={isLoading}
                placeholder="Paste role requirements, responsibilities, and must-have skill stack..."
                className={`w-full p-3 text-xs sm:text-sm bg-slate-50/50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition-colors resize-none leading-relaxed font-sans ${
                  isLoading ? 'opacity-60 cursor-not-allowed' : ''
                }`}
              />
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
                <span>{jobDescription.length} characters</span>

                <div className="flex items-center gap-3 ml-auto">
                  {usePreIndexedCorpus && (
                    <label className="flex items-center gap-1.5 text-xs text-slate-600">
                      <span>Show top</span>
                      <select
                        value={topN}
                        onChange={(e) => setTopN(Number(e.target.value))}
                        disabled={isLoading}
                        aria-label="Show top"
                        className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      >
                        <option value={5}>5</option>
                        <option value={10}>10</option>
                        <option value={20}>20</option>
                        <option value={50}>50</option>
                      </select>
                    </label>
                  )}

                  <Button
                    size="md"
                    variant="primary"
                    onClick={handleStartScreening}
                    isLoading={isLoading}
                    disabled={isLoading || isPoolUploading || !jobDescription.trim()}
                    rightIcon={<ArrowRight className="w-4 h-4" />}
                  >
                    Screen & Rank Candidates
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Could not analyze (N) list (Upload Files mode) */}
      {!isLoading && failedList.length > 0 && (
        <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/40 text-xs space-y-2">
          <div className="flex items-center gap-2 font-semibold text-rose-900">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Could not analyze ({failedList.length})</span>
          </div>
          <div className="divide-y divide-rose-100 max-h-48 overflow-y-auto">
            {failedList.map((item, idx) => (
              <div key={idx} className="py-2 flex items-center justify-between gap-3 text-slate-700">
                <span className="font-mono text-slate-900 truncate max-w-xs font-medium">
                  {item.fileName}
                </span>
                <span className="text-rose-700 text-[11px] text-right">{item.reason}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Candidate Pool Screening Header (Meta, Skill Source, JD Skills, Warnings) */}
      {!isLoading && resultsMode === 'relevance' && screeningMeta && (
        <div className="space-y-3">
          <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                {screeningMeta.job_title && (
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    {screeningMeta.job_title}
                  </h3>
                )}
                <p className="text-xs sm:text-sm font-medium text-slate-700">
                  Ranked {screeningMeta.total_candidates} candidates · showing top {screeningMeta.returned}
                </p>
              </div>

              {screeningMeta.skill_source && (
                <span
                  className={`text-xs font-medium px-2.5 py-1 rounded-full border ${
                    screeningMeta.skill_source === 'ai'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {screeningMeta.skill_source === 'ai'
                    ? 'Skills: AI-extracted'
                    : 'Skills: keywords (AI unavailable)'}
                </span>
              )}
            </div>

            {screeningMeta.jd_skills && screeningMeta.jd_skills.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {screeningMeta.jd_skills.map((skill, idx) => (
                  <span
                    key={idx}
                    className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            )}
          </div>

          {screeningMeta.warnings && screeningMeta.warnings.length > 0 && (
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 text-xs text-amber-900 space-y-1.5">
              {screeningMeta.warnings.map((w, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Results Section */}
      <div className="space-y-4">
        {candidates.length > 0 ? (
          viewMode === 'table' ? (
            <CandidateTable
              candidates={candidates}
              mode={resultsMode}
              screeningKey={screeningRunKey}
              onSelectCandidate={handleOpenCandidate}
              onCompareCandidates={handleOpenCompare}
              onRunFullAnalysis={resultsMode === 'relevance' ? handleRunFullAnalysis : undefined}
              analyzingResumeId={analyzingResumeId}
              analysisErrors={analysisErrors}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {candidates.map((cand) => (
                <CandidateCard
                  key={cand.resume_id}
                  candidate={cand}
                  mode={resultsMode}
                  onSelect={handleOpenCandidate}
                  onRunFullAnalysis={resultsMode === 'relevance' ? handleRunFullAnalysis : undefined}
                  isAnalyzing={analyzingResumeId === cand.resume_id}
                  anyAnalyzing={analyzingResumeId !== null}
                  analysisError={analysisErrors[cand.resume_id]}
                />
              ))}
            </div>
          )
        ) : (
          !isLoading && (
            <EmptyState
              icon={<Users className="w-8 h-8 text-slate-400" />}
              title="No Candidates Screened Yet"
              description="Provide a job description above and start screening to retrieve ranked candidates."
            />
          )
        )}
      </div>

      {/* Side-by-Side Comparison Modal */}
      <CandidateCompareModal
        candidates={candidatesToCompare}
        mode={resultsMode}
        isOpen={compareModalOpen}
        onClose={() => setCompareModalOpen(false)}
        onSelectCandidate={(cand) => {
          setCompareModalOpen(false);
          handleOpenCandidate(cand);
        }}
      />
    </div>
  );
};
