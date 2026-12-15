import type {
  AnalysisHistoryItem,
  CandidateScreeningResult,
  MatchResult,
} from '../types';

export interface EvaluationSessionScope {
  target?: 'active' | 'history';
  historyId?: string | null;
  jobDescription?: string;
}

export function doesSessionMatchScope(
  session: { id?: string | null; jobDescription?: string | null },
  scope: EvaluationSessionScope | undefined,
  sessionKind: 'active' | 'history'
): boolean {
  if (!scope) {
    return true;
  }

  if (scope.historyId) {
    if (session.id !== scope.historyId) {
      return false;
    }
  } else if (scope.target && scope.target !== sessionKind) {
    return false;
  }

  if (
    scope.jobDescription !== undefined &&
    session.jobDescription !== undefined &&
    session.jobDescription !== null &&
    session.jobDescription !== scope.jobDescription
  ) {
    return false;
  }

  return true;
}

export function applyMatchResultToCandidates(
  candidates: CandidateScreeningResult[],
  resumeId: string,
  matchResult: MatchResult
): { updated: boolean; candidates: CandidateScreeningResult[] } {
  if (!candidates.some((c) => c.resume_id === resumeId)) {
    return { updated: false, candidates };
  }

  return {
    updated: true,
    candidates: candidates.map((c) =>
      c.resume_id === resumeId ? { ...c, match_result: matchResult } : c
    ),
  };
}

export function applyScopedMatchResultToHistoryItems(
  items: AnalysisHistoryItem[],
  resumeId: string,
  matchResult: MatchResult,
  scope?: EvaluationSessionScope
): { updatedItem: AnalysisHistoryItem | null; items: AnalysisHistoryItem[] } {
  if (!scope?.historyId) {
    return { updatedItem: null, items };
  }

  let updatedItem: AnalysisHistoryItem | null = null;
  const nextItems = items.map((item) => {
    if (
      item.id !== scope.historyId ||
      !Array.isArray(item.candidates) ||
      !doesSessionMatchScope(
        { id: item.id, jobDescription: item.job_description },
        scope,
        'history'
      )
    ) {
      return item;
    }

    const { updated, candidates } = applyMatchResultToCandidates(
      item.candidates,
      resumeId,
      matchResult
    );
    if (!updated) {
      return item;
    }

    updatedItem = {
      ...item,
      candidates,
    };
    return updatedItem;
  });

  return { updatedItem, items: nextItems };
}
