import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Languages, Loader2, RefreshCw } from 'lucide-react';
import { aiApi } from '../../api/ai.api.js';
import { mapApiErrorMessage } from '../../api/client.js';
import { useLocale } from '../../i18n/LocaleContext.jsx';
import { fmt } from '../../i18n/v2.messages.js';

/**
 * Generated content keeps the language it was generated in (the experiment language);
 * the interface language may differ. When it does, the teacher can request translations.
 * They are produced by the AI on request, labelled as translations, shown beside the
 * original and never stored, so the original evidence is never modified.
 */
const ContentLanguageContext = createContext(null);

const MAX_ITEMS = 30;
const MAX_CHARS = 11000;
const MAX_TEXT = 4000;

export const dirFor = (language) => (language === 'ar' ? 'rtl' : 'ltr');

function chunk(texts) {
  const batches = [];
  let current = [];
  let size = 0;
  for (const text of texts) {
    if (current.length && (current.length >= MAX_ITEMS || size + text.length > MAX_CHARS)) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(text);
    size += text.length;
  }
  if (current.length) batches.push(current);
  return batches;
}

export function ContentLanguageProvider({ language, runId, children }) {
  const { t, locale } = useLocale();
  const contentLanguage = language === 'ar' || language === 'en' ? language : null;
  const mismatch = Boolean(contentLanguage && contentLanguage !== locale);
  const [enabled, setEnabled] = useState(false);
  const [translations, setTranslations] = useState({}); // `${locale}\u0000${text}` -> { text, generatedBy }
  const [status, setStatus] = useState({ state: 'idle', error: '' });
  const [registryVersion, setRegistryVersion] = useState(0);
  const registry = useRef(new Map());
  const failed = useRef(new Set());
  const inFlight = useRef(new Set());
  const bumpTimer = useRef(null);

  const register = useCallback((text) => {
    registry.current.set(text, (registry.current.get(text) ?? 0) + 1);
    clearTimeout(bumpTimer.current);
    bumpTimer.current = setTimeout(() => setRegistryVersion((n) => n + 1), 30);
    return () => {
      const count = (registry.current.get(text) ?? 1) - 1;
      if (count <= 0) registry.current.delete(text);
      else registry.current.set(text, count);
    };
  }, []);

  useEffect(() => () => clearTimeout(bumpTimer.current), []);

  useEffect(() => {
    if (!enabled || !mismatch || !runId) return undefined;
    const target = locale;
    const missing = [...registry.current.keys()].filter((text) => {
      const key = `${target}\u0000${text}`;
      return !translations[key] && !failed.current.has(key) && !inFlight.current.has(key);
    });
    if (missing.length === 0) return undefined;
    let cancelled = false;
    missing.forEach((text) => inFlight.current.add(`${target}\u0000${text}`));
    setStatus({ state: 'loading', error: '' });
    (async () => {
      for (const batch of chunk(missing)) {
        try {
          const result = await aiApi.translate({
            runId,
            targetLanguage: target,
            items: batch.map((text, index) => ({ id: `t${index}`, text })),
          });
          const next = {};
          result.translations.forEach((item) => {
            const source = batch[Number(item.id.slice(1))];
            if (source !== undefined) next[`${target}\u0000${source}`] = { text: item.text, generatedBy: result.generatedBy };
          });
          setTranslations((map) => ({ ...map, ...next }));
        } catch (error) {
          batch.forEach((text) => failed.current.add(`${target}\u0000${text}`));
          if (!cancelled) setStatus({ state: 'error', error: mapApiErrorMessage(error, t) });
          batch.forEach((text) => inFlight.current.delete(`${target}\u0000${text}`));
          return;
        }
        batch.forEach((text) => inFlight.current.delete(`${target}\u0000${text}`));
      }
      if (!cancelled) setStatus({ state: 'idle', error: '' });
    })();
    return () => { cancelled = true; };
    // `translations` is read for filtering only; a finished batch must not retrigger the effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, mismatch, runId, locale, registryVersion]);

  const retry = useCallback(() => {
    failed.current.clear();
    setStatus({ state: 'idle', error: '' });
    setRegistryVersion((n) => n + 1);
  }, []);

  const value = useMemo(
    () => ({ contentLanguage, mismatch, enabled, setEnabled, translations, status, register, retry, runId }),
    [contentLanguage, mismatch, enabled, translations, status, register, retry, runId]
  );
  return <ContentLanguageContext.Provider value={value}>{children}</ContentLanguageContext.Provider>;
}

export function useContentLanguage() {
  return useContext(ContentLanguageContext);
}

/**
 * Renders one piece of AI-generated content in its own language. With translations on,
 * a clearly labelled translation follows it. Never use it for verbatim quotations of the
 * teacher's explanation (X-Ray passages): those must stay exactly as written.
 */
export function GeneratedText({ text }) {
  const ctx = useContentLanguage();
  const { t, locale } = useLocale();
  const value = typeof text === 'string' ? text.trim() : '';
  const translatable = Boolean(ctx?.mismatch && ctx.enabled && ctx.runId && value && value.length <= MAX_TEXT);
  const register = ctx?.register;

  useEffect(() => {
    if (!translatable) return undefined;
    return register(value);
  }, [translatable, register, value]);

  if (!value) return text ?? null;
  const translation = translatable ? ctx.translations[`${locale}\u0000${value}`] : null;
  return (
    <>
      <span lang={ctx?.contentLanguage ?? undefined} dir="auto">{text}</span>
      {translation ? (
        <span className="ath-translation" lang={locale} dir={dirFor(locale)} role="note">
          <span className="ath-translation-label">
            {translation.generatedBy === 'mock' ? t.v2.contentLanguage.mockTranslationLabel : translation.generatedBy === 'demo' ? t.v2.contentLanguage.demoTranslationLabel : t.v2.contentLanguage.translationLabel}
          </span>
          {translation.text}
        </span>
      ) : null}
    </>
  );
}

/** Experiment-language badge plus, when the interface language differs, the translation control. */
export function ContentLanguageBar() {
  const ctx = useContentLanguage();
  const { t } = useLocale();
  if (!ctx?.contentLanguage) return null;
  const m = t.v2.contentLanguage;
  const name = m.names[ctx.contentLanguage];
  return (
    <div className="ath-content-lang" data-testid="content-language">
      <span className="ath-badge ath-badge--aqua"><Languages aria-hidden="true" width={14} height={14} />{fmt(m.badge, { language: name })}</span>
      {ctx.mismatch ? (
        <div className="ath-notice" role="note">
          <Languages aria-hidden="true" />
          <div className="ath-stack" style={{ gap: 8 }}>
            <p style={{ margin: 0 }}>{fmt(m.mismatch, { language: name })}</p>
            {ctx.runId ? (
              <div className="ath-row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <button type="button" className="ath-btn ath-btn--sm" aria-pressed={ctx.enabled} onClick={() => ctx.setEnabled(!ctx.enabled)}>
                  {ctx.enabled ? m.hideTranslations : m.showTranslations}
                </button>
                {ctx.enabled && ctx.status.state === 'loading' ? (
                  <span className="ath-small" role="status"><Loader2 className="ath-spin" aria-hidden="true" width={14} height={14} /> {m.translating}</span>
                ) : null}
                {ctx.enabled && ctx.status.state === 'error' ? (
                  <span className="ath-small" role="alert">
                    {m.translateError} {ctx.status.error}{' '}
                    <button type="button" className="ath-btn ath-btn--sm" onClick={ctx.retry}><RefreshCw aria-hidden="true" />{t.v2.common.retry}</button>
                  </span>
                ) : null}
              </div>
            ) : null}
            {ctx.enabled ? <p className="ath-small" style={{ margin: 0 }}>{m.translationNote}</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
