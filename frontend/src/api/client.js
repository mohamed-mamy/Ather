import axios from 'axios';
import { getStoredCredential } from '../auth/token-storage.js';
import { bypassesDemo, demoAdapter, isDemoActive } from '../demo/demoMode.js';

export class ApiError extends Error {
  constructor({ status = 0, code = 'INTERNAL', message = 'Request failed.', fields = null }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

const apiBaseUrl =
  (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1').replace(/\/+$/, '');

export const httpClient = axios.create({
  baseURL: apiBaseUrl,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

httpClient.interceptors.request.use((config) => {
  // Guided demo: answered in the browser from prepared data; never sent to the server.
  if (isDemoActive() && !bypassesDemo(config.url)) {
    config.adapter = demoAdapter;
    return config;
  }
  // UI language (set by LocaleProvider on <html lang>). The API uses it only to localise
  // catalogue data such as virtual learner profiles, never an experiment's generated content.
  if (typeof document !== 'undefined' && document.documentElement?.lang) {
    config.headers = config.headers ?? {};
    config.headers['Accept-Language'] = document.documentElement.lang === 'ar' ? 'ar' : 'en';
  }
  if (config.skipAuth !== true) {
    const credential = getStoredCredential();
    if (credential) {
      config.headers = config.headers ?? {};
      config.headers.Authorization = `Bearer ${credential}`;
    }
  }
  return config;
});

httpClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (!error.response) {
      return Promise.reject(
        new ApiError({
          status: 0,
          code: 'NETWORK_ERROR',
          message: 'Could not reach the server.',
        })
      );
    }

    const { status, data } = error.response;
    const envelopeError = data?.error;
    const code = envelopeError?.code || (status === 401 ? 'CREDENTIAL_INVALID' : 'INTERNAL');
    const message = envelopeError?.message || 'Request failed.';
    const fields = envelopeError?.fields || null;

    if (
      status === 401 &&
      error.config?.skipAuth !== true &&
      typeof unauthorizedHandler === 'function'
    ) {
      unauthorizedHandler(code);
    }

    return Promise.reject(new ApiError({ status, code, message, fields }));
  }
);

export function mapApiErrorMessage(error, t) {
  if (error instanceof ApiError) {
    if (t.errors[error.code]) {
      return t.errors[error.code];
    }
    return error.message || t.errors.INTERNAL;
  }
  return t.errors.INTERNAL;
}
