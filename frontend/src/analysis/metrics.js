// Shared, pure helpers for evidence-derived metrics. No value here is ever estimated:
// every number is computed from persisted assessment scores (0–100 rubric scale).

export const RUBRIC_METRICS = Object.freeze([
  { key: 'overall', field: 'overall' },
  { key: 'understanding', field: 'conceptualUnderstanding' },
  { key: 'application', field: 'applicationCorrectness' },
  { key: 'transfer', field: 'transferScore' },
  { key: 'distinction', field: 'conceptDistinction' },
  { key: 'reasoning', field: 'reasoningQuality' },
]);

export function isScore(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
}

/** Arithmetic mean of valid scores, or null when there is no valid value. */
export function mean(values) {
  const valid = (values ?? []).filter(isScore);
  if (valid.length === 0) return null;
  return valid.reduce((sum, value) => sum + value, 0) / valid.length;
}

export function round1(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  return Math.round(value * 10) / 10;
}

/** Formats a number with at most one decimal (no trailing .0). */
export function formatScore(value) {
  const rounded = round1(value);
  if (rounded === null) return '—';
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatSigned(value) {
  const rounded = round1(value);
  if (rounded === null) return '—';
  const text = Number.isInteger(rounded) ? String(Math.abs(rounded)) : Math.abs(rounded).toFixed(1);
  if (rounded > 0) return `+${text}`;
  if (rounded < 0) return `−${text}`;
  return '0';
}

/** Score band used by Heatmap/Classroom colouring. */
export function scoreBand(value) {
  if (!isScore(value)) return 'missing';
  if (value >= 75) return 'strong';
  if (value >= 50) return 'developing';
  return 'weak';
}

export function normalizeKey(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function assessmentFor(results, explanationId, learnerId) {
  return (
    (results?.assessments ?? []).find(
      (item) => item.explanationId === explanationId && item.learnerId === learnerId
    ) ?? null
  );
}

export function simulationFor(results, explanationId, learnerId) {
  return (
    (results?.simulations ?? []).find(
      (item) => item.explanationId === explanationId && item.learnerId === learnerId
    ) ?? null
  );
}
