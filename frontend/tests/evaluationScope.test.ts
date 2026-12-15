import assert from 'node:assert/strict';
import test from 'node:test';
import type { AnalysisHistoryItem, CandidateScreeningResult, MatchResult } from '../src/types/index.ts';
import {
  applyMatchResultToCandidates,
  applyScopedMatchResultToHistoryItems,
  doesSessionMatchScope,
  type EvaluationSessionScope,
} from '../src/utils/evaluationScope.ts';

function makeCandidate(resumeId: string, name = 'Jordan Lee'): CandidateScreeningResult {
  return {
    resume_id: resumeId,
    file_name: `${name.replace(/\s+/g, '_')}.pdf`,
    candidate_name: name,
    score: 88,
    relevance: 88,
    score_type: 'relevance',
    matched_skills: ['python', 'sql'],
    missing_skills: ['docker'],
  };
}

function makeMatchResult(jobTitle: string, score: number): MatchResult {
  return {
    final_score: score,
    verdict: score >= 80 ? 'Strong Match' : score >= 65 ? 'Moderate Match' : 'Weak Match',
    job_title: jobTitle,
    breakdown: {
      skill_overlap: 28,
      semantic_similarity: 20,
      experience_match: 24,
      education_match: 10,
    },
    breakdown_max: {
      skill_overlap: 35,
      semantic_similarity: 25,
      experience_match: 30,
      education_match: 10,
    },
    skill_gap: {
      matched_skills: ['python'],
      missing_skills: [],
      weighted_overlap: 0.85,
    },
    experience: {
      total_months: 48,
      relevant_months: 36,
      internship_months: 0,
      required_min_years: 3,
      compatibility: 'High',
      roles: [],
    },
    education: {
      qualifications: [],
      required_education: [],
      compatibility: 'Meets',
    },
    insights: ['Strong technical alignment'],
    recommendations: [],
    evidence: [],
    warnings: [],
  };
}

test('doesSessionMatchScope prevents cross-job active/history contamination', () => {
  const activeJobA = {
    id: 'hist-job-a',
    jobDescription: 'Senior Frontend Engineer building React and TypeScript applications.',
  };
  const historyJobB = {
    id: 'hist-job-b',
    jobDescription: 'Senior Java Backend Engineer building Spring Boot microservices.',
  };

  const scopeHistoryJobB: EvaluationSessionScope = {
    target: 'history',
    historyId: 'hist-job-b',
    jobDescription: historyJobB.jobDescription,
  };

  assert.equal(doesSessionMatchScope(activeJobA, scopeHistoryJobB, 'active'), false);
  assert.equal(doesSessionMatchScope(historyJobB, scopeHistoryJobB, 'history'), true);

  const staleActiveScopeWithChangedSession: EvaluationSessionScope = {
    target: 'active',
    historyId: 'hist-job-a',
    jobDescription: activeJobA.jobDescription,
  };
  const activeJobC = {
    id: 'hist-job-c',
    jobDescription: 'Staff Data Scientist using PyTorch and ML pipelines.',
  };
  assert.equal(
    doesSessionMatchScope(activeJobC, staleActiveScopeWithChangedSession, 'active'),
    false
  );
});

test('applyScopedMatchResultToHistoryItems updates only the targeted job history record', () => {
  const sharedResumeId = 'resume-jordan-lee-123';
  const frontendJd = 'Senior Frontend Engineer with React, TypeScript, and Vite experience.';
  const javaJd = 'Senior Java Backend Engineer with Spring Boot, Kafka, and PostgreSQL.';

  const historyItems: AnalysisHistoryItem[] = [
    {
      id: 'hist-frontend',
      candidate_name: '3 Candidates Ranked',
      file_name: 'Candidate Pool (Top 3)',
      job_title: 'Frontend Engineer',
      score: 92,
      score_type: 'relevance',
      date: '2026-12-15 10:00',
      type: 'bulk',
      job_description: frontendJd,
      candidates: [makeCandidate(sharedResumeId), makeCandidate('other-id', 'Alex Mercer')],
    },
    {
      id: 'hist-java',
      candidate_name: '3 Candidates Ranked',
      file_name: 'Candidate Pool (Top 3)',
      job_title: 'Java Backend Engineer',
      score: 64,
      score_type: 'relevance',
      date: '2026-12-15 10:05',
      type: 'bulk',
      job_description: javaJd,
      candidates: [makeCandidate(sharedResumeId), makeCandidate('other-id', 'Alex Mercer')],
    },
  ];

  const frontendEval = makeMatchResult('Frontend Engineer', 91);
  const { updatedItem, items } = applyScopedMatchResultToHistoryItems(
    historyItems,
    sharedResumeId,
    frontendEval,
    {
      target: 'history',
      historyId: 'hist-frontend',
      jobDescription: frontendJd,
    }
  );

  assert.ok(updatedItem);
  assert.equal(updatedItem.id, 'hist-frontend');
  assert.equal(items[0].candidates?.[0].match_result?.job_title, 'Frontend Engineer');
  assert.equal(items[0].candidates?.[0].match_result?.final_score, 91);
  assert.equal(items[0].candidates?.[1].match_result, undefined);

  // Crucial invariant: the same candidate under Java Backend job must NOT receive the Frontend evaluation
  assert.equal(items[1].candidates?.[0].match_result, undefined);
});

test('applyMatchResultToCandidates updates only matching resume_id immutably', () => {
  const list = [makeCandidate('id-1', 'Alice'), makeCandidate('id-2', 'Bob')];
  const result = makeMatchResult('ML Engineer', 84);

  const { updated, candidates } = applyMatchResultToCandidates(list, 'id-2', result);
  assert.equal(updated, true);
  assert.notEqual(candidates, list);
  assert.equal(candidates[0].match_result, undefined);
  assert.equal(candidates[1].match_result?.final_score, 84);
  assert.equal(list[1].match_result, undefined);

  const missing = applyMatchResultToCandidates(list, 'does-not-exist', result);
  assert.equal(missing.updated, false);
  assert.equal(missing.candidates, list);
});

test('doesSessionMatchScope rejects mismatched job descriptions even without historyId', () => {
  const frontendJd = 'Senior Frontend Engineer React & TypeScript';
  const scope: EvaluationSessionScope = {
    target: 'active',
    historyId: null,
    jobDescription: frontendJd,
  };

  assert.equal(
    doesSessionMatchScope({ id: null, jobDescription: frontendJd }, scope, 'active'),
    true
  );
  assert.equal(
    doesSessionMatchScope(
      { id: null, jobDescription: 'Backend Java Engineer Spring Boot' },
      scope,
      'active'
    ),
    false
  );
  assert.equal(
    doesSessionMatchScope({ id: null, jobDescription: frontendJd }, scope, 'history'),
    false
  );
});
