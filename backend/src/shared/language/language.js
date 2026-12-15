/**
 * Experiment language support. ATHER supports Arabic ('ar') and English ('en').
 *
 * The experiment language is chosen when the experiment is created, frozen into every
 * run snapshot, and passed to every AI stage. AI output is checked by script: natural-
 * language values must be written in the requested script. Identifiers, enum values,
 * verbatim quotations and copies of teacher input are exempt, so mixed-language teacher
 * input, proper names, formulas and code do not cause false mismatches.
 */
export const SUPPORTED_LANGUAGES = Object.freeze(['ar', 'en']);

const ARABIC_LETTER = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/gu;
const LATIN_LETTER = /[A-Za-zÀ-ɏ]/gu;

export function isSupportedLanguage(value) {
  return SUPPORTED_LANGUAGES.includes(value);
}

export function scriptCounts(text) {
  const value = String(text ?? '');
  return {
    arabic: (value.match(ARABIC_LETTER) ?? []).length,
    latin: (value.match(LATIN_LETTER) ?? []).length,
  };
}

/** Majority script of the given texts; `fallback` when they contain no letters. */
export function detectLanguage(texts, fallback = 'en') {
  const all = (Array.isArray(texts) ? texts : [texts]).flat().filter(Boolean).join(' ');
  const { arabic, latin } = scriptCounts(all);
  if (arabic === 0 && latin === 0) return fallback;
  return arabic >= latin ? 'ar' : 'en';
}

/**
 * Language of an experiment or experiment snapshot. Records created before the language
 * field existed have none: their language is inferred from the teacher-entered content.
 */
export function resolveExperimentLanguage(experiment) {
  if (isSupportedLanguage(experiment?.language)) return experiment.language;
  return detectLanguage([
    experiment?.title,
    experiment?.concept,
    experiment?.subject,
    experiment?.description,
    ...(experiment?.learningObjectives ?? []),
  ]);
}

const LANGUAGE_NAMES = { ar: 'Arabic (Modern Standard Arabic)', en: 'English' };

export function languageDirective(language) {
  if (!isSupportedLanguage(language)) return '';
  return [
    `OUTPUT LANGUAGE: ${LANGUAGE_NAMES[language]}.`,
    `Write every natural-language string value of the JSON output in ${LANGUAGE_NAMES[language]}, even when parts of the input are written in another language.`,
    'Do not translate or alter: JSON keys, enum values, identifiers (such as questionId, explanationId, learnerId), programming code, mathematical formulas and symbols, proper names, or text that must be quoted verbatim from the input (such as triggerInExplanation and originalPassage). Keep such quotations exactly as they appear in the source.',
    'Do not mix languages in your own sentences.',
  ].join('\n');
}

export function languageCorrection(language) {
  return `LANGUAGE CORRECTION: your previous answer was not written in ${LANGUAGE_NAMES[language]}. Rewrite every natural-language value in ${LANGUAGE_NAMES[language]} and keep verbatim quotations unchanged.`;
}

/** Keys whose values are identifiers, enums, names or verbatim copies, never checked. */
export const LANGUAGE_EXEMPT_KEYS = Object.freeze([
  'id', 'questionId', 'explanationId', 'learnerId',
  'type', 'difficulty', 'level', 'correctness', 'confidenceLevel', 'priority',
  'triggerInExplanation', 'originalPassage', 'passage',
  'objective', 'sharedObjectives',
  'benefitedLearnerProfiles', 'strugglingLearnerProfiles', 'targetLearnerProfiles',
]);

// Quoted spans are treated as citations of the source, which may legitimately be in
// another language (mixed-language teacher input).
const QUOTED = /"[^"\n]{0,600}"|“[^”\n]{0,600}”|«[^»\n]{0,600}»|‘[^’\n]{0,600}’/gu;

export function stripQuotations(text) {
  return String(text ?? '').replace(QUOTED, ' ');
}

/** All string leaves of a JSON request: text the model may legitimately echo verbatim. */
export function collectSourceTexts(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return [];
  }
  const out = [];
  (function walk(value) {
    if (typeof value === 'string') {
      if (value.trim().length >= 4) out.push(value.trim());
    } else if (Array.isArray(value)) {
      value.forEach(walk);
    } else if (value && typeof value === 'object') {
      Object.values(value).forEach(walk);
    }
  })(parsed);
  // Longest first so a long passage is removed before its fragments.
  return [...new Set(out)].sort((a, b) => b.length - a.length).slice(0, 400);
}

function removeEchoes(text, sourceTexts) {
  let result = text;
  for (const source of sourceTexts) {
    if (result.includes(source)) result = result.split(source).join(' ');
  }
  return result;
}

function collectProse(value, exempt, path, out) {
  if (typeof value === 'string') {
    out.push({ path, text: stripQuotations(value) });
    return out;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectProse(item, exempt, `${path}[${index}]`, out));
    return out;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (exempt.has(key)) continue;
      collectProse(child, exempt, path ? `${path}.${key}` : key, out);
    }
  }
  return out;
}

const MIN_LETTERS_PER_STRING = 24;
const MIN_STRING_TARGET_RATIO = 0.3;
const MIN_OVERALL_TARGET_RATIO = 0.6;

/**
 * Checks that the prose in `data` is written in `language`. `sourceTexts` are input strings
 * the output may quote verbatim; they are removed before counting.
 * Returns { ok, ratio, offending: [{ path, ratio }] } — never the text itself (no content in logs).
 */
export function checkLanguage(data, language, { exemptKeys = [], sourceTexts = [] } = {}) {
  if (!isSupportedLanguage(language)) return { ok: true, ratio: null, offending: [] };
  const exempt = new Set([...LANGUAGE_EXEMPT_KEYS, ...exemptKeys]);
  // Verbatim echoes of the request's own input (teacher text, learner traits, quotations)
  // are not the model's prose: mixed-language teacher input must not cause a mismatch.
  const prose = collectProse(data, exempt, '', []).map((item) => ({ ...item, text: removeEchoes(item.text, sourceTexts) }));
  let target = 0;
  let total = 0;
  const offending = [];
  for (const { path, text } of prose) {
    const { arabic, latin } = scriptCounts(text);
    const letters = arabic + latin;
    const hit = language === 'ar' ? arabic : latin;
    target += hit;
    total += letters;
    if (letters >= MIN_LETTERS_PER_STRING && hit / letters < MIN_STRING_TARGET_RATIO) {
      offending.push({ path, ratio: Math.round((hit / letters) * 100) / 100 });
    }
  }
  const ratio = total === 0 ? 1 : target / total;
  const ok = offending.length === 0 && (total < MIN_LETTERS_PER_STRING || ratio >= MIN_OVERALL_TARGET_RATIO);
  return { ok, ratio: Math.round(ratio * 100) / 100, offending: offending.slice(0, 10) };
}
