import { ApiError } from '../../types';

function resolveApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (configured) {
    return configured;
  }
  if (import.meta.env.DEV) {
    return 'http://localhost:8000';
  }
  if (typeof console !== 'undefined' && console.error) {
    console.error('[Config Error] VITE_API_BASE_URL is not configured for this production build.');
  }
  return '';
}

const API_BASE_URL = resolveApiBaseUrl();

const DEFAULT_TIMEOUT_MS = 90_000;
const GET_WAKEUP_RETRY_DELAYS_MS = [1500, 3000];

interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
  timeoutMs?: number;
}

/**
 * Sanitizes technical or internal backend errors into friendly, production-grade messages.
 * Prevents raw technical error codes or stack traces from reaching end users.
 */
function sanitizeErrorMessage(status: number, rawMessage?: string): string {
  const lower = (rawMessage || '').toLowerCase();

  // Unsupported media type
  if (status === 415 || lower.includes('pdf') || lower.includes('unsupported') || lower.includes('extension')) {
    return 'This file format is not supported. Please upload a valid PDF document.';
  }

  // File size limit
  if (status === 413 || lower.includes('size') || lower.includes('too large') || lower.includes('payload')) {
    return 'The uploaded file exceeds the size limit. Please upload a PDF under 10MB.';
  }

  // Unprocessable input or validation error
  if (status === 422) {
    if (lower.includes('job') || lower.includes('description')) {
      return 'Please provide a valid job description before continuing.';
    }
    if (lower.includes('corrupt') || lower.includes('parse') || lower.includes('resume')) {
      return "We couldn't process this resume. Please ensure it is a valid text-based PDF.";
    }
    return 'The provided information could not be processed. Please check your inputs.';
  }

  // Service unavailable (e.g. Render Free waking up, LLM, server busy)
  if (status === 503 || status === 502 || status === 504 || lower.includes('unavailable')) {
    return 'The backend service is waking up or temporarily busy. Please try again in a few seconds.';
  }

  // Request timeout
  if (lower.includes('timeout') || lower.includes('timed out')) {
    return 'The server took too long to respond—it may be waking up from inactivity or loading AI models. Please try again.';
  }

  // Not found
  if (status === 404) {
    return 'The requested analysis or candidate record could not be found.';
  }

  // Network connection error
  if (status === 0 || lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Unable to connect to the server. Please check your connection and try again.';
  }

  // Generic internal server error
  if (status >= 500) {
    return 'Something went wrong while processing your request. Please try again.';
  }

  return 'An unexpected error occurred. Please try again.';
}

export class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  private buildUrl(endpoint: string, params?: Record<string, string | number | boolean | undefined>): string {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const fullPath = `${this.baseUrl}${cleanEndpoint}`;
    const isAbsolute = /^https?:\/\//i.test(fullPath);
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
    const url = isAbsolute ? new URL(fullPath) : new URL(fullPath, origin);
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          url.searchParams.append(key, String(value));
        }
      });
    }
    return isAbsolute ? url.toString() : `${url.pathname}${url.search}`;
  }

  public async request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    if (!this.baseUrl) {
      throw {
        message: 'Application configuration error: backend API URL (VITE_API_BASE_URL) is missing.',
        status: 0,
      } satisfies ApiError;
    }

    const { params, headers, timeoutMs = DEFAULT_TIMEOUT_MS, signal: callerSignal, ...customConfig } = options;
    const url = this.buildUrl(endpoint, params);
    const method = (customConfig.method || 'GET').toUpperCase();
    const maxRetries = method === 'GET' ? GET_WAKEUP_RETRY_DELAYS_MS.length : 0;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const controller = new AbortController();
      let timedOut = false;
      const onCallerAbort = () => controller.abort();
      if (callerSignal) {
        if (callerSignal.aborted) {
          controller.abort();
        } else {
          callerSignal.addEventListener('abort', onCallerAbort, { once: true });
        }
      }

      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);

      const config: RequestInit = {
        ...customConfig,
        method,
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...headers,
        },
      };

      try {
        const response = await fetch(url, config);
        const isJson = response.headers.get('content-type')?.includes('application/json');
        const data = isJson ? await response.json() : await response.text();

        if (!response.ok) {
          if (
            attempt < maxRetries &&
            (response.status === 502 || response.status === 503 || response.status === 504)
          ) {
            await new Promise((resolve) => setTimeout(resolve, GET_WAKEUP_RETRY_DELAYS_MS[attempt]));
            continue;
          }

          if (typeof console !== 'undefined' && console.error) {
            console.error(`[API Error] ${method} ${endpoint} -> Status ${response.status}`, data);
          }

          const rawDetail = typeof data === 'object' && data !== null && 'detail' in data
            ? String((data as { detail: unknown }).detail)
            : typeof data === 'string'
            ? data
            : undefined;

          const errorCode =
            typeof data === 'object' && data !== null && typeof (data as { error_code?: unknown }).error_code === 'string'
              ? (data as { error_code: string }).error_code
              : undefined;
          const friendlyMessage =
            errorCode && rawDetail ? rawDetail : sanitizeErrorMessage(response.status, rawDetail);

          const error: ApiError = {
            message: friendlyMessage,
            status: response.status,
            error_code: errorCode,
          };
          throw error;
        }

        return data as T;
      } catch (err: unknown) {
        if (callerSignal?.aborted) {
          throw {
            message: 'Request cancelled.',
            status: 0,
          } satisfies ApiError;
        }

        if ((err as ApiError).message && (err as ApiError).status !== undefined) {
          throw err;
        }

        if (timedOut) {
          throw {
            message: sanitizeErrorMessage(504, 'timeout'),
            status: 504,
          } satisfies ApiError;
        }

        if (attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, GET_WAKEUP_RETRY_DELAYS_MS[attempt]));
          continue;
        }

        if (typeof console !== 'undefined' && console.error) {
          console.error(`[Network Error] ${method} ${endpoint}`, err);
        }

        const networkError: ApiError = {
          message: sanitizeErrorMessage(0),
          status: 0,
        };
        throw networkError;
      } finally {
        clearTimeout(timer);
        if (callerSignal) {
          callerSignal.removeEventListener('abort', onCallerAbort);
        }
      }
    }

    throw {
      message: sanitizeErrorMessage(0),
      status: 0,
    } satisfies ApiError;
  }

  public get<T>(endpoint: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  public post<T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<T> {
    const isFormData = body instanceof FormData;
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: isFormData ? body : JSON.stringify(body),
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(options?.headers || {}),
      },
    });
  }

  public delete<T>(endpoint: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }
}

export const apiClient = new ApiClient();
