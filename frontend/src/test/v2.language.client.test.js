import { describe, it, expect, afterEach } from 'vitest';
import { httpClient } from '../api/client.js';

describe('V2 — API client language header', () => {
  const originalAdapter = httpClient.defaults.adapter;
  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter;
    document.documentElement.lang = '';
  });

  async function sentHeaders() {
    let captured = null;
    httpClient.defaults.adapter = async (config) => {
      captured = config.headers;
      return { data: { data: {} }, status: 200, statusText: 'OK', headers: {}, config };
    };
    await httpClient.get('/learners', { skipAuth: true });
    return captured;
  }

  it('sends the interface language as Accept-Language', async () => {
    document.documentElement.lang = 'ar';
    expect((await sentHeaders())['Accept-Language']).toBe('ar');
    document.documentElement.lang = 'en';
    expect((await sentHeaders())['Accept-Language']).toBe('en');
  });
});
