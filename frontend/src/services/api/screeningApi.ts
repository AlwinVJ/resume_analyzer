import { apiClient } from './client';
import {
  CandidateScreeningResult,
  ScreeningResult,
  PoolEvidence,
  CompatibilityLevel,
  EducationCompatibility,
} from '../../types';

export interface RawCandidateResponse {
  rank?: number;
  resume_id?: string;
  candidate: string;
  file_name?: string;
  candidate_name?: string;
  score: number;
  relevance?: number;
  score_type?: 'match' | 'relevance';
  semantic_similarity?: number;
  skill_coverage?: number;
  matched_skills?: string[];
  missing_skills?: string[];
  missing_required_skills?: string[];
  evidence?: PoolEvidence[];
  experience_years?: number | null;
  experience_compatibility?: CompatibilityLevel | null;
  education_compatibility?: EducationCompatibility | null;
}

export interface RawScreeningResponse {
  job_title?: string | null;
  total_candidates?: number;
  returned?: number;
  skill_source?: 'ai' | 'keywords' | null;
  jd_skills?: string[];
  warnings?: string[];
  candidates: RawCandidateResponse[];
}

export const screeningApi = {
  /**
   * Run candidate pool screening against indexed resumes.
   * Endpoint: POST /screen
   * Preserves exact backend order and 0-100 relevance score without conversion or verdict derivation.
   */
  async screen(jobDescription: string, topN: number = 10): Promise<ScreeningResult> {
    const payload = {
      job_description: jobDescription,
      top_n: topN,
    };

    const data = await apiClient.post<RawScreeningResponse>('/screen', payload);

    const candidates: CandidateScreeningResult[] = (data.candidates || []).map((c, index) => {
      const relevance = c.relevance ?? c.score;
      const cleanFileName = c.file_name || c.candidate.replace(/^.*[\\/]/, '');
      const fallbackName = cleanFileName
        .replace(/_Resume.*|\.pdf.*$/i, '')
        .replace(/[-_]/g, ' ');

      return {
        rank: c.rank ?? index + 1,
        resume_id: c.resume_id || `res-${index + 1}-${cleanFileName}`,
        file_name: cleanFileName,
        candidate_name: c.candidate_name || fallbackName || cleanFileName,
        score: relevance,
        relevance,
        score_type: c.score_type || 'relevance',
        semantic_similarity: c.semantic_similarity,
        skill_coverage: c.skill_coverage,
        matched_skills: c.matched_skills || [],
        missing_skills: c.missing_skills || [],
        missing_required_skills: c.missing_required_skills || [],
        evidence: c.evidence || [],
        experience_years: c.experience_years ?? null,
        experience_compatibility: c.experience_compatibility ?? null,
        education_compatibility: c.education_compatibility ?? null,
      };
    });

    return {
      job_title: data.job_title ?? null,
      total_candidates: data.total_candidates ?? candidates.length,
      returned: data.returned ?? candidates.length,
      skill_source: data.skill_source ?? null,
      jd_skills: data.jd_skills || [],
      warnings: data.warnings || [],
      candidates,
    };
  },
};
