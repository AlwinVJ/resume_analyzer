import { apiClient } from './client';
import { PoolResponse, ResumeDetail, UploadResumeResponse } from '../../types';

export const resumeApi = {
  /**
   * List all resumes in the candidate pool (including unreadable/duplicate entries).
   * Endpoint: GET /resumes
   */
  async listPool(): Promise<PoolResponse> {
    return apiClient.get<PoolResponse>('/resumes');
  },

  /**
   * Fetch detailed resume information and extracted sections by ID.
   * Endpoint: GET /resumes/{resume_id}
   */
  async getResume(id: string): Promise<ResumeDetail> {
    return apiClient.get<ResumeDetail>(`/resumes/${encodeURIComponent(id)}`);
  },

  /**
   * Upload a single resume PDF into the candidate pool.
   * Endpoint: POST /resumes
   */
  async uploadToPool(file: File, signal?: AbortSignal): Promise<UploadResumeResponse> {
    const formData = new FormData();
    formData.append('file', file);

    return apiClient.post<UploadResumeResponse>('/resumes', formData, { signal });
  },

  /**
   * Delete a resume from the candidate pool by ID.
   * Endpoint: DELETE /resumes/{resume_id}
   */
  async deleteFromPool(id: string): Promise<void> {
    await apiClient.delete(`/resumes/${encodeURIComponent(id)}`);
  },
};
