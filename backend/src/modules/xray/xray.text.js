/**
 * Text utilities shared by X-Ray evidence linking. Pure and deterministic.
 * A passage is "located" only when it occurs verbatim (whitespace/case-insensitive)
 * inside the tested explanation snapshot; nothing is ever fuzzily invented.
 */
export function normalizeForMatch(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function stripQuotes(value) {
  return String(value ?? '')
    .trim()
    .replace(/^["'“”«»]+|["'“”«»]+$/g, '')
    .trim();
}

export function isVerbatimPassage(content, passage) {
  const needle = normalizeForMatch(stripQuotes(passage));
  if (needle.length < 4) return false;
  return normalizeForMatch(content).includes(needle);
}

/** True when a simulation misconception trigger refers to (overlaps) the given passage. */
export function triggerMatchesPassage(trigger, passage) {
  const a = normalizeForMatch(stripQuotes(trigger));
  const b = normalizeForMatch(stripQuotes(passage));
  if (a.length < 4 || b.length < 4) return false;
  return a.includes(b) || b.includes(a);
}
