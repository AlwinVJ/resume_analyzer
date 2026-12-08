import { apiClient } from './client';
import { PoolResponse, PoolUploadResponse, ResumeProfile } from '../../types';

export const resumeApi = {
  /**
   * Add a PDF resume to the persistent candidate pool (indexed immediately).
   * Endpoint: POST /resumes
   */
  async uploadResume(file: File): Promise<PoolUploadResponse> {
    const formData = new FormData();
    formData.append('file', file);

    return apiClient.post<PoolUploadResponse>('/resumes', formData);
  },

  /**
   * List all resumes stored in the candidate pool.
   * Endpoint: GET /resumes
   */
  async listResumes(): Promise<PoolResponse> {
    return apiClient.get<PoolResponse>('/resumes');
  },

  /**
   * Remove a resume from the candidate pool (deletes stored file & index entry).
   * Endpoint: DELETE /resumes/{resume_id}
   */
  async deleteResume(resumeId: string): Promise<{ deleted: string }> {
    return apiClient.delete<{ deleted: string }>(`/resumes/${encodeURIComponent(resumeId)}`);
  },

  /**
   * Fetch a parsed resume profile by ID.
   * Endpoint: GET /resumes/{resume_id}
   */
  async getResume(resumeId: string): Promise<ResumeProfile> {
    return apiClient.get<ResumeProfile>(`/resumes/${encodeURIComponent(resumeId)}`);
  },
};
