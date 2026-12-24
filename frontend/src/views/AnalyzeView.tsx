import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { analysisApi } from '../services/api/analysisApi';
import { screeningApi } from '../services/api/screeningApi';
import { resumeApi } from '../services/api/resumeApi';
import { historyApi } from '../services/api/historyApi';
import {
  MatchResult,
  ApiError,
  PoolResponse,
  CandidateScreeningResult,
} from '../types';
import { AnalysisResultView } from '../components/analysis/AnalysisResultView';
import { Button } from '../components/common/Button';
import { ErrorAlert } from '../components/common/ErrorAlert';
import { ElapsedTime } from '../components/common/ElapsedTime';
import { CircularProgress } from '../components/common/CircularProgress';
import { verdictForScore } from '../utils/verdict';
import { monthsFromResult } from '../utils/experience';
import {
  FileText,
  Files,
  Upload,
  X,
  Clipboard,
  Trash2,
  ArrowRight,
  Check,
  Database,
  UploadCloud,
  Plus,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Info,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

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

export const AnalyzeView: React.FC = () => {
  const {
    analyzeMode,
    setAnalyzeMode,
    setCurrentTab,
    selectedMatchResult,
    setSelectedMatchResult,
    activeScreeningSession,
    setActiveScreeningSession,
  } = useApp();

  // Individual analysis state
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [jobDescription, setJobDescription] = useState<string>(
    analyzeMode === 'bulk' ? activeScreeningSession?.jobDescription || '' : ''
  );
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [activeResult, setActiveResult] = useState<MatchResult | null>(selectedMatchResult);

  // Bulk analysis state
  const [bulkSource, setBulkSource] = useState<'pool' | 'upload'>(
    activeScreeningSession?.mode === 'upload' ? 'upload' : 'pool'
  );
  const [bulkFiles, setBulkFiles] = useState<File[]>([]);
  const [isBulkDragging, setIsBulkDragging] = useState(false);
  const [topN, setTopN] = useState<number>(10);
  const [batchItems, setBatchItems] = useState<FileBatchItem[]>([]);

  // Candidate pool state
  const [poolInfo, setPoolInfo] = useState<PoolResponse | null>(null);
  const [poolLoading, setPoolLoading] = useState<boolean>(false);
  const [poolError, setPoolError] = useState<string | null>(null);
  const [showUnreadablePoolFiles, setShowUnreadablePoolFiles] = useState<boolean>(false);
  const [showPoolManager, setShowPoolManager] = useState<boolean>(false);
  const [deletingPoolId, setDeletingPoolId] = useState<string | null>(null);
  const [isPoolUploading, setIsPoolUploading] = useState<boolean>(false);
  const [poolUploadStatuses, setPoolUploadStatuses] = useState<PoolUploadStatus[]>([]);

  const singleFileInputRef = useRef<HTMLInputElement>(null);
  const bulkFileInputRef = useRef<HTMLInputElement>(null);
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
    void fetchPool();
  }, [fetchPool]);

  useEffect(() => {
    setActiveResult(selectedMatchResult);
  }, [selectedMatchResult]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      poolAbortControllerRef.current?.abort();
    };
  }, []);

  const validateSinglePdf = (file: File): string | null => {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      return 'This file format is not supported. Please upload a valid PDF document.';
    }
    if (file.size > 10 * 1024 * 1024) {
      return 'The uploaded file exceeds the 10MB limit. Please upload a smaller PDF.';
    }
    return null;
  };

  const handleSingleFileSelect = (file: File) => {
    const errMsg = validateSinglePdf(file);
    if (errMsg) {
      setError({ message: errMsg });
      return;
    }
    setError(null);
    setResumeFile(file);
  };

  const handleSingleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleSingleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const handleBulkFilesDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsBulkDragging(false);
    if (isLoading) return;
    const files = Array.from(e.dataTransfer.files);
    if (files.length) {
      setBatchItems([]);
      setBulkFiles((prev) => [...prev, ...files]);
    }
  };

  const handleBulkFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.currentTarget.files ?? []);
    e.currentTarget.value = '';
    if (files.length) {
      setBatchItems([]);
      setBulkFiles((prev) => [...prev, ...files]);
    }
  };

  const handlePoolFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;

    const selectedFiles = Array.from(e.target.files);
    e.target.value = '';

    const controller = new AbortController();
    poolAbortControllerRef.current = controller;

    setIsPoolUploading(true);
    const initialStatuses: PoolUploadStatus[] = selectedFiles.map((file) => {
      const errMsg = validateSinglePdf(file);
      if (errMsg) {
        return {
          fileName: file.name,
          status: 'error',
          message: errMsg,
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

  const handleDeleteFromPool = async (resumeId: string) => {
    if (deletingPoolId) return;
    setDeletingPoolId(resumeId);
    setPoolError(null);
    try {
      await resumeApi.deleteFromPool(resumeId);
      await fetchPool();
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      setPoolError(apiErr.message || 'Could not remove resume from candidate pool.');
    } finally {
      setDeletingPoolId(null);
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setJobDescription(text);
    } catch {
      // Clipboard read not granted by browser
    }
  };

  const handleRunIndividual = async () => {
    const submittedFile = resumeFile;
    const submittedJd = jobDescription;
    if (!submittedFile) {
      setError({ message: 'Please attach a candidate resume PDF to analyze.' });
      return;
    }
    if (submittedJd.trim().length < 50) {
      setError({
        message: 'Please provide a job description of at least 50 characters.',
      });
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      const result = await analysisApi.analyze({
        file: submittedFile,
        job_description: submittedJd,
      });

      setActiveResult(result);
      setSelectedMatchResult(result);

      await historyApi.saveHistoryItem({
        id: `analysis-${Date.now()}`,
        candidate_name:
          result.candidate_name || submittedFile.name.replace(/\.pdf$/i, '').replace(/[-_]/g, ' '),
        file_name: result.file_name || submittedFile.name,
        job_title: result.job_title || 'Position Evaluated',
        score: result.final_score,
        score_type: 'match',
        verdict: result.verdict,
        date: new Date().toISOString().replace('T', ' ').substring(0, 16),
        type: 'single',
        result,
        job_description_snippet: submittedJd.trim().slice(0, 160),
        job_description: submittedJd,
      });
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      setError({
        message: apiErr.message || 'Something went wrong while analyzing this resume. Please try again.',
        status: apiErr.status,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleRunBulk = async () => {
    const submittedJd = jobDescription;
    if (submittedJd.trim().length < 50) {
      setError({
        message: 'Please provide a job description of at least 50 characters.',
      });
      return;
    }
    if (bulkSource === 'upload' && bulkFiles.length === 0) {
      setError({
        message: 'Please attach at least one PDF resume to analyze, or switch to Candidate Pool.',
      });
      return;
    }

    setError(null);
    setIsLoading(true);

    if (bulkSource === 'pool') {
      try {
        const result = await screeningApi.screen(submittedJd, topN);
        const historyId = result.candidates.length > 0 ? `screening-${Date.now()}` : null;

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
          jobDescription: submittedJd,
          processedAt: new Date().toISOString(),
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
              job_description_snippet: submittedJd.trim().slice(0, 160),
              job_description: submittedJd,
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

        setCurrentTab('screening');
      } catch (err: unknown) {
        const apiErr = err as ApiError;
        setError({
          message:
            apiErr.message || 'Candidate screening is temporarily unavailable. Please try again later.',
          status: apiErr.status,
        });
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Multi-file sequential batch via POST /analyze
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const initialBatch: FileBatchItem[] = bulkFiles.map((file) => {
      const validationErr = validateSinglePdf(file);
      if (validationErr) {
        return { file, status: 'failed', error: validationErr };
      }
      return { file, status: 'waiting' };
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
            job_description: submittedJd,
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

      if (controller.signal.aborted) return;

      successfulCandidates.sort((a, b) => b.score - a.score);
      const historyId = successfulCandidates.length > 0 ? `screening-${Date.now()}` : null;

      setActiveScreeningSession({
        mode: 'upload',
        candidates: successfulCandidates,
        screeningMeta: null,
        failedList: localFailedList,
        historyId,
        jobDescription: submittedJd,
        processedAt: new Date().toISOString(),
      });

      if (successfulCandidates.length === 0 && localFailedList.length > 0) {
        setError({
          message: 'No resumes were analyzed. See the error under each file below.',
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
            job_title:
              successfulCandidates[0]?.match_result?.job_title || 'Bulk Role Evaluation',
            score: avgScore,
            score_type: 'match',
            verdict: verdictForScore(avgScore),
            date: new Date().toISOString().replace('T', ' ').substring(0, 16),
            type: 'bulk',
            candidates: successfulCandidates,
            job_description_snippet: submittedJd.trim().slice(0, 160),
            job_description: submittedJd,
            schema_version: 2,
          });
        } catch (saveErr) {
          console.warn('Failed to save screening history record:', saveErr);
        }
        setCurrentTab('screening');
      }
    } finally {
      setIsLoading(false);
    }
  };

  if (activeResult) {
    return (
      <AnalysisResultView
        result={activeResult}
        onBack={() => {
          setActiveResult(null);
          setSelectedMatchResult(null);
        }}
        onReAnalyze={() => {
          setActiveResult(null);
          void handleRunIndividual();
        }}
      />
    );
  }

  const jdCharCount = jobDescription.trim().length;
  const jdReady = jdCharCount >= 50;
  const sourceReady =
    analyzeMode === 'individual'
      ? Boolean(resumeFile)
      : bulkSource === 'pool'
      ? (poolInfo?.total ?? 0) > 0
      : bulkFiles.length > 0;

  const doneCount = batchItems.filter((i) => i.status === 'done').length;
  const failedCount = batchItems.filter((i) => i.status === 'failed').length;
  const processedCount = doneCount + failedCount;
  const waitingCount = batchItems.filter((i) => i.status === 'waiting').length;
  const inFlightItem = batchItems.find((i) => i.status === 'analyzing');

  const unreadablePoolResumes = (poolInfo?.resumes || []).filter((r) => r.status !== 'ok');
  const readablePoolResumes = (poolInfo?.resumes || []).filter((r) => r.status === 'ok');

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-charcoal-500">
          Analysis Workspace
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-normal text-charcoal-900 tracking-tight mt-2">
          Analyze resumes against a role
        </h1>
        <p className="text-sm text-charcoal-600 mt-1.5">
          Choose individual or bulk evaluation, provide your resumes and target job description, then generate structured results.
        </p>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 border border-ivory-200 bg-[#EFECE2]/65 rounded-sm overflow-hidden">
        <button
          type="button"
          disabled={isLoading || isPoolUploading}
          onClick={() => {
            setAnalyzeMode('individual');
            setError(null);
          }}
          className={`p-4 sm:px-5 text-left transition-colors flex items-start gap-3.5 border-b sm:border-b-0 sm:border-r border-ivory-200 relative ${
            analyzeMode === 'individual'
              ? 'bg-[#FDFCF8] text-charcoal-900'
              : 'text-charcoal-600 hover:bg-[#FDFCF8]/50'
          }`}
        >
          {analyzeMode === 'individual' && (
            <span className="absolute top-0 left-0 right-0 h-[2px] bg-forest-800" />
          )}
          <div className="w-8 h-8 rounded-sm bg-ivory-100 border border-ivory-200 flex items-center justify-center text-forest-800 shrink-0 mt-0.5">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <span className="text-sm font-medium text-charcoal-900 block">
              Individual analysis
            </span>
            <span className="text-xs text-charcoal-500 block mt-0.5">
              One resume, one detailed evaluation report.
            </span>
          </div>
        </button>

        <button
          type="button"
          disabled={isLoading || isPoolUploading}
          onClick={() => {
            setAnalyzeMode('bulk');
            setError(null);
          }}
          className={`p-4 sm:px-5 text-left transition-colors flex items-start gap-3.5 relative ${
            analyzeMode === 'bulk'
              ? 'bg-[#FDFCF8] text-charcoal-900'
              : 'text-charcoal-600 hover:bg-[#FDFCF8]/50'
          }`}
        >
          {analyzeMode === 'bulk' && (
            <span className="absolute top-0 left-0 right-0 h-[2px] bg-forest-800" />
          )}
          <div className="w-8 h-8 rounded-sm bg-ivory-100 border border-ivory-200 flex items-center justify-center text-forest-800 shrink-0 mt-0.5">
            <Files className="w-4 h-4" />
          </div>
          <div>
            <span className="text-sm font-medium text-charcoal-900 block">
              Bulk analysis
            </span>
            <span className="text-xs text-charcoal-500 block mt-0.5">
              Rank the candidate pool or evaluate a batch of PDFs against one role.
            </span>
          </div>
        </button>
      </div>

      {/* Error Alert */}
      {error && (
        <ErrorAlert
          title="Analysis Could Not Be Completed"
          message={error.message}
          onDismiss={() => setError(null)}
          onRetry={analyzeMode === 'individual' ? handleRunIndividual : handleRunBulk}
        />
      )}

      {/* Truthful Progress / Loading Banner */}
      {isLoading && (
        analyzeMode === 'bulk' && bulkSource === 'upload' ? (
          <div className="bg-[#FDFCF8] border border-ivory-200 p-6 rounded-sm">
            <div className="flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-8">
              <CircularProgress
                completed={processedCount}
                total={batchItems.length}
                failed={failedCount}
              />
              <div className="space-y-1.5 text-center sm:text-left text-xs" aria-live="polite">
                <div className="font-serif text-lg text-charcoal-900">
                  Evaluating Uploaded Batch
                </div>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 font-mono text-[11px]">
                  <span className="text-forest-800 font-medium">{doneCount} analyzed</span>
                  {failedCount > 0 && (
                    <span className="text-rose-700 font-medium">· {failedCount} failed</span>
                  )}
                  {waitingCount > 0 && (
                    <span className="text-charcoal-400">· {waitingCount} waiting</span>
                  )}
                </div>
                {inFlightItem && (
                  <div className="text-charcoal-600 truncate max-w-sm font-mono text-[11px] pt-1">
                    Processing: <span className="font-semibold text-charcoal-900">{inFlightItem.file.name}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-[#FDFCF8] border border-ivory-200 p-6 rounded-sm flex flex-col items-center text-center">
            <Loader2 className="w-6 h-6 text-forest-800 animate-spin mb-2.5" />
            <p className="font-serif text-lg text-charcoal-900">
              {analyzeMode === 'individual'
                ? 'Evaluating resume against job description...'
                : 'Screening candidate pool against job description...'}
            </p>
            <p className="text-xs text-charcoal-500 mt-1 max-w-md leading-relaxed">
              {analyzeMode === 'individual'
                ? 'Extracting skills, experience timeline, education, and matching evidence. First request after inactivity may take 30–60s while the backend wakes up and initializes AI models.'
                : 'Ranking indexed pool resumes by semantic alignment and skill coverage. First request after inactivity may take 30–60s while the backend wakes up and initializes AI models.'}
            </p>
            <ElapsedTime
              fileName={analyzeMode === 'individual' ? resumeFile?.name : undefined}
              prefix={analyzeMode === 'individual' ? 'Analyzing' : 'Screening pool'}
            />
          </div>
        )
      )}

      {/* Main Two-Column Form + Sticky Brief */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left Inputs (8 cols) */}
        <div className="lg:col-span-8 space-y-8">
          {/* 01 Resume / Candidate Source */}
          <section className="editorial-rule pt-4 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs text-charcoal-400">01</span>
                <h2 className="font-serif text-2xl font-normal text-charcoal-900">
                  {analyzeMode === 'individual' ? 'Resume' : 'Candidate source'}
                </h2>
              </div>

              {analyzeMode === 'bulk' && (
                <div className="inline-flex border border-ivory-200 bg-[#EFECE2]/70 rounded-sm p-0.5 text-xs">
                  <button
                    type="button"
                    disabled={isLoading || isPoolUploading}
                    onClick={() => setBulkSource('pool')}
                    className={`px-3 py-1.5 rounded-sm flex items-center gap-1.5 transition-colors ${
                      bulkSource === 'pool'
                        ? 'bg-[#FDFCF8] text-forest-800 font-medium shadow-card'
                        : 'text-charcoal-600 hover:text-charcoal-900'
                    }`}
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>Candidate Pool</span>
                  </button>
                  <button
                    type="button"
                    disabled={isLoading || isPoolUploading}
                    onClick={() => setBulkSource('upload')}
                    className={`px-3 py-1.5 rounded-sm flex items-center gap-1.5 transition-colors ${
                      bulkSource === 'upload'
                        ? 'bg-[#FDFCF8] text-forest-800 font-medium shadow-card'
                        : 'text-charcoal-600 hover:text-charcoal-900'
                    }`}
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Upload PDFs</span>
                  </button>
                </div>
              )}
            </div>

            {analyzeMode === 'individual' ? (
              <div>
                <input
                  type="file"
                  ref={singleFileInputRef}
                  accept=".pdf,application/pdf"
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleSingleFileSelect(e.target.files[0]);
                  }}
                  className="hidden"
                />

                {!resumeFile ? (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                    }}
                    onDrop={handleSingleDrop}
                    onClick={() => singleFileInputRef.current?.click()}
                    className={`relative border border-dashed rounded-sm px-6 py-10 flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
                      isDragging
                        ? 'border-forest-800 bg-sage-50'
                        : 'border-ivory-300 bg-[#FDFCF8] hover:border-charcoal-400'
                    }`}
                  >
                    {/* Subtle editorial corner marks */}
                    <span className="absolute top-2.5 left-2.5 w-2.5 h-2.5 border-t border-l border-charcoal-300 pointer-events-none" />
                    <span className="absolute top-2.5 right-2.5 w-2.5 h-2.5 border-t border-r border-charcoal-300 pointer-events-none" />
                    <span className="absolute bottom-2.5 left-2.5 w-2.5 h-2.5 border-b border-l border-charcoal-300 pointer-events-none" />
                    <span className="absolute bottom-2.5 right-2.5 w-2.5 h-2.5 border-b border-r border-charcoal-300 pointer-events-none" />

                    <div className="w-10 h-10 rounded-sm bg-ivory-100 border border-ivory-200 flex items-center justify-center text-charcoal-700 mb-3.5">
                      <Upload className="w-4 h-4" />
                    </div>
                    <p className="font-serif text-xl text-charcoal-900">
                      Drag and drop a resume here
                    </p>
                    <p className="text-xs text-charcoal-500 mt-1">
                      or select a PDF file from your computer
                    </p>
                    <div className="mt-4">
                      <Button type="button" size="sm" variant="primary" className="pointer-events-none">
                        Select file
                      </Button>
                    </div>
                    <p className="mt-4 text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-400">
                      PDF Only · Up to 10 MB
                    </p>
                  </div>
                ) : (
                  <div className="p-4 bg-[#FDFCF8] border border-forest-800/30 rounded-sm flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-sm bg-forest-800 text-ivory-50 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-sm font-medium text-charcoal-900 block truncate">
                          {resumeFile.name}
                        </span>
                        <span className="text-[11px] font-mono text-charcoal-500 block mt-0.5">
                          {(resumeFile.size / 1024).toFixed(1)} KB · PDF document
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setResumeFile(null);
                        if (singleFileInputRef.current) singleFileInputRef.current.value = '';
                      }}
                      className="p-1.5 rounded-sm text-charcoal-400 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                      aria-label="Remove attached file"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ) : bulkSource === 'pool' ? (
              <div className="bg-[#FDFCF8] border border-ivory-200 rounded-sm p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-medium text-charcoal-900">
                      <Database className="w-4 h-4 text-forest-800" />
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
                    <p className="text-xs text-charcoal-500 mt-1">
                      Pre-screens every readable PDF in the indexed pool (60% semantic similarity + 40% skill coverage).
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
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
                      leftIcon={!isPoolUploading ? <Plus className="w-3.5 h-3.5 text-forest-800" /> : undefined}
                    >
                      Add resumes to pool
                    </Button>
                  </div>
                </div>

                {poolError && (
                  <div className="text-xs text-rose-700 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{poolError}</span>
                  </div>
                )}

                {unreadablePoolResumes.length > 0 && (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => setShowUnreadablePoolFiles((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-terracotta-700 hover:text-charcoal-900"
                    >
                      <span>· {unreadablePoolResumes.length} could not be read</span>
                      {showUnreadablePoolFiles ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {showUnreadablePoolFiles && (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto bg-ivory-50 p-3 rounded-sm border border-terracotta-200">
                        {unreadablePoolResumes.map((r) => (
                          <div key={r.resume_id} className="text-xs space-y-0.5">
                            <span className="font-mono font-medium text-charcoal-900 block truncate">
                              {r.file_name}
                            </span>
                            <span className="text-terracotta-700 block">
                              {r.error || r.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {poolUploadStatuses.length > 0 && (
                  <div className="p-3 rounded-sm border border-ivory-200 bg-ivory-50 space-y-1.5 text-xs max-h-36 overflow-y-auto">
                    {poolUploadStatuses.map((item, idx) => (
                      <div
                        key={`${item.fileName}-${idx}`}
                        className="flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="font-mono text-charcoal-700 truncate max-w-[200px]">
                          {item.fileName}
                        </span>
                        <span
                          className={`font-medium flex items-center gap-1 shrink-0 ${
                            item.status === 'added'
                              ? 'text-forest-800'
                              : item.status === 'already_in_pool'
                              ? 'text-charcoal-600'
                              : item.status === 'error'
                              ? 'text-rose-700'
                              : 'text-charcoal-500'
                          }`}
                        >
                          {item.status === 'added' && <CheckCircle2 className="w-3 h-3" />}
                          {item.status === 'already_in_pool' && <Info className="w-3 h-3" />}
                          {item.status === 'error' && <AlertCircle className="w-3 h-3" />}
                          {item.status === 'uploading' && <Loader2 className="w-3 h-3 animate-spin" />}
                          <span className="max-w-[190px] truncate" title={item.message}>
                            {item.message}
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Collapsible Pool Inventory + Top N Setting */}
                <div className="pt-3 border-t border-ivory-200 flex flex-wrap items-center justify-between gap-3">
                  {readablePoolResumes.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setShowPoolManager((prev) => !prev)}
                      className="text-xs font-medium text-charcoal-600 hover:text-forest-800 inline-flex items-center gap-1"
                    >
                      <span>
                        {showPoolManager ? 'Hide indexed resumes' : `View indexed resumes (${readablePoolResumes.length})`}
                      </span>
                      {showPoolManager ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  ) : (
                    <span className="text-xs text-charcoal-400">
                      Add PDFs to build a searchable candidate pool.
                    </span>
                  )}

                  <label className="flex items-center gap-2 text-xs text-charcoal-600 ml-auto">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-charcoal-500">
                      Show top
                    </span>
                    <select
                      value={topN}
                      onChange={(e) => setTopN(Number(e.target.value))}
                      disabled={isLoading}
                      aria-label="Show top"
                      className="bg-ivory-50 border border-ivory-200 rounded-sm px-2.5 py-1 text-xs font-mono font-medium text-charcoal-900 focus:outline-none focus:border-forest-800"
                    >
                      <option value={5}>5</option>
                      <option value={10}>10</option>
                      <option value={20}>20</option>
                      <option value={50}>50</option>
                    </select>
                  </label>
                </div>

                {showPoolManager && readablePoolResumes.length > 0 && (
                  <div className="max-h-48 overflow-y-auto divide-y divide-ivory-200 border border-ivory-200 rounded-sm bg-ivory-50/70">
                    {readablePoolResumes.map((r) => (
                      <div
                        key={r.resume_id}
                        className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-charcoal-900 block truncate">
                            {r.candidate_name}
                          </span>
                          <span className="font-mono text-[11px] text-charcoal-500 block truncate">
                            {r.file_name}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={deletingPoolId === r.resume_id || isLoading}
                          onClick={() => handleDeleteFromPool(r.resume_id)}
                          className="p-1 text-charcoal-400 hover:text-rose-700 rounded-sm transition-colors disabled:opacity-40"
                          title={`Remove ${r.file_name} from pool`}
                        >
                          {deletingPoolId === r.resume_id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              /* Bulk Upload PDFs Mode */
              <div className="space-y-3">
                <input
                  type="file"
                  ref={bulkFileInputRef}
                  multiple
                  accept=".pdf,application/pdf"
                  onChange={handleBulkFileChange}
                  disabled={isLoading}
                  className="hidden"
                />
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!isLoading) setIsBulkDragging(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    setIsBulkDragging(false);
                  }}
                  onDrop={handleBulkFilesDrop}
                  onClick={() => {
                    if (!isLoading) bulkFileInputRef.current?.click();
                  }}
                  className={`border border-dashed rounded-sm px-6 py-8 flex flex-col items-center justify-center text-center transition-colors ${
                    isLoading
                      ? 'opacity-60 cursor-not-allowed bg-ivory-100 border-ivory-200'
                      : isBulkDragging
                      ? 'border-forest-800 bg-sage-50 cursor-pointer'
                      : 'border-ivory-300 bg-[#FDFCF8] hover:border-charcoal-400 cursor-pointer'
                  }`}
                >
                  <UploadCloud className="w-5 h-5 text-forest-800 mb-2.5" />
                  <p className="font-serif text-lg text-charcoal-900">
                    Upload multiple candidate PDFs
                  </p>
                  <p className="text-xs text-charcoal-500 mt-1">
                    Each file is scored individually via full role evaluation. Up to 10 MB per PDF.
                  </p>
                </div>

                {bulkFiles.length > 0 && (
                  <div className="bg-[#FDFCF8] border border-ivory-200 rounded-sm divide-y divide-ivory-200 max-h-48 overflow-y-auto">
                    {bulkFiles.map((f, idx) => (
                      <div
                        key={`${f.name}-${idx}`}
                        className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileText className="w-3.5 h-3.5 text-forest-800 shrink-0" />
                            <span className="font-mono text-charcoal-800 truncate">{f.name}</span>
                            <span className="text-[11px] font-mono text-charcoal-400 shrink-0">
                              {(f.size / 1024).toFixed(0)} KB
                            </span>
                          </div>
                          {batchItems[idx]?.error && (
                            <p className="mt-1 pl-6 text-rose-700 break-words">{batchItems[idx].error}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => {
                            setBatchItems([]);
                            setBulkFiles((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          className="p-1 text-charcoal-400 hover:text-rose-700 disabled:opacity-40"
                          aria-label={`Remove ${f.name}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 02 Role to Evaluate Against */}
          <section className="editorial-rule pt-4 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs text-charcoal-400">02</span>
                <h2 className="font-serif text-2xl font-normal text-charcoal-900">
                  Role to evaluate against
                </h2>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={handlePasteFromClipboard}
                  className="text-charcoal-600 hover:text-forest-800 inline-flex items-center gap-1 transition-colors"
                >
                  <Clipboard className="w-3.5 h-3.5" />
                  <span>Paste description</span>
                </button>
                {jobDescription.length > 0 && (
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => setJobDescription('')}
                    className="text-charcoal-400 hover:text-rose-700 inline-flex items-center gap-1 transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="job-description-input"
                className="text-xs font-medium text-charcoal-700 block"
              >
                Job description
              </label>
              <textarea
                id="job-description-input"
                rows={8}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                disabled={isLoading}
                placeholder="Paste the role's responsibilities, required skills, and experience..."
                className="w-full p-4 text-sm bg-[#FDFCF8] border border-ivory-200 rounded-sm text-charcoal-900 placeholder:text-charcoal-400 focus:outline-none focus:border-forest-800 transition-colors resize-y leading-relaxed"
              />
              <div className="flex items-center justify-between text-xs text-charcoal-500">
                <span>Requirements and must-have skills give the clearest comparison.</span>
                <span className="font-mono text-[11px] text-charcoal-500 shrink-0 ml-3">
                  {jobDescription.length} chars
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Right Sticky Analysis Brief (4 cols) */}
        <aside className="lg:col-span-4 lg:sticky lg:top-8 editorial-rule pt-4 space-y-5">
          <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-500">
            03 · Analysis Brief
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 ${
                  sourceReady
                    ? 'bg-forest-800 border-forest-800 text-ivory-50'
                    : 'bg-[#FDFCF8] border-ivory-300 text-transparent'
                }`}
              >
                <Check className="w-3 h-3" />
              </span>
              <span className={sourceReady ? 'text-charcoal-900 font-medium' : 'text-charcoal-500'}>
                {analyzeMode === 'individual'
                  ? 'Resume attached'
                  : bulkSource === 'pool'
                  ? `Pool indexed (${poolInfo?.total ?? 0})`
                  : `${bulkFiles.length} ${bulkFiles.length === 1 ? 'resume' : 'resumes'} queued`}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <span
                className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 ${
                  jdReady
                    ? 'bg-forest-800 border-forest-800 text-ivory-50'
                    : 'bg-[#FDFCF8] border-ivory-300 text-transparent'
                }`}
              >
                <Check className="w-3 h-3" />
              </span>
              <span className={jdReady ? 'text-charcoal-900 font-medium' : 'text-charcoal-500'}>
                Job description provided {jdReady ? '' : '(min 50 chars)'}
              </span>
            </div>
          </div>

          <div className="pt-2 space-y-2.5">
            <Button
              size="lg"
              variant="primary"
              className="w-full justify-center"
              onClick={analyzeMode === 'individual' ? handleRunIndividual : handleRunBulk}
              isLoading={isLoading}
              disabled={isLoading || isPoolUploading || !sourceReady || !jdReady}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              {analyzeMode === 'individual'
                ? 'Analyze Resume'
                : bulkSource === 'pool'
                ? 'Screen Candidate Pool'
                : 'Analyze Resume Batch'}
            </Button>

            <p className="text-[11px] text-charcoal-500 leading-relaxed">
              {!sourceReady || !jdReady
                ? 'Attach your resume source and provide a complete job description (50+ characters) to begin.'
                : analyzeMode === 'individual'
                ? 'Generates a full match report with skill coverage, experience fit, education check, and resume citations.'
                : bulkSource === 'pool'
                ? `Ranks the candidate pool by relevance and shows the top ${topN} matches.`
                : 'Evaluates each uploaded PDF sequentially and ranks all candidates by match score.'}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};
