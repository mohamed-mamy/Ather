/**
 * UI language of a request, from the Accept-Language header the frontend sends.
 * Used only to localise catalogue data (virtual learner profiles); it never changes
 * the language of an experiment's generated content.
 */
export function requestLanguage(req) {
  const header = String(req?.get?.('Accept-Language') ?? req?.headers?.['accept-language'] ?? '');
  return /^\s*ar\b/i.test(header) ? 'ar' : 'en';
}
