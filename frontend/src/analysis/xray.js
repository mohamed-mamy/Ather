import { assessmentFor, simulationFor } from './metrics.js';

const QUOTES = /^["'“”«»]+|["'“”«»]+$/g;

export function stripQuotes(value) {
  return String(value ?? '').trim().replace(QUOTES, '').trim();
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Finds a VERBATIM occurrence of `phrase` inside `content` (case-insensitive, any whitespace
 * between words). Returns { start, end } offsets into the original content, or null.
 * Paraphrases are deliberately NOT matched: an unlocated reference is reported as such.
 */
export function locatePassage(content, phrase) {
  const cleaned = stripQuotes(phrase);
  if (cleaned.length < 4) return null;
  const tokens = cleaned.split(/\s+/).filter(Boolean).map(escapeRegExp);
  if (tokens.length === 0) return null;
  const pattern = new RegExp(tokens.join('\\s+'), 'iu');
  const match = pattern.exec(String(content ?? ''));
  if (!match) return null;
  return { start: match.index, end: match.index + match[0].length };
}

function flaggedAnswers(results, explanationId, learner) {
  const assessment = assessmentFor(results, explanationId, learner.learnerId);
  if (!assessment) return [];
  const gradeById = new Map((assessment.scores?.perQuestion ?? []).map((g) => [g.questionId, g]));
  const questionById = new Map((assessment.questions ?? []).map((q) => [q.questionId, q]));
  return (assessment.answers ?? [])
    .map((answer) => {
      const grade = gradeById.get(answer.questionId) ?? null;
      return {
        learnerId: learner.learnerId,
        learnerName: learner.name,
        questionId: answer.questionId,
        question: questionById.get(answer.questionId)?.prompt ?? '',
        responseText: answer.responseText,
        reflectsMisconception: Boolean(answer.reflectsMisconception),
        correctness: grade?.correctness ?? null,
        score: typeof grade?.score === 'number' ? grade.score : null,
        rationale: grade?.rationale ?? '',
      };
    })
    .filter((item) => item.reflectsMisconception || item.correctness === 'incorrect');
}

/**
 * Builds X-Ray diagnostics for ONE tested explanation from persisted run evidence.
 *  - findings: verbatim-located passages (overlapping spans merged) with the simulated
 *    misconceptions that cite them (INFERRED) and the flagged graded answers of the linked
 *    learners (OBSERVED).
 *  - unlocated: misconceptions whose cited trigger is not found verbatim (never highlighted).
 *  - unattributed: misconceptions with no cited trigger.
 */
export function buildXray(results, explanationId) {
  const snapshot = (results?.explanationSnapshots ?? []).find((e) => e.explanationId === explanationId) ?? null;
  const content = snapshot?.content ?? '';
  const spans = [];
  const unlocated = [];
  const unattributed = [];

  for (const learner of results?.learnerSnapshots ?? []) {
    const simulation = simulationFor(results, explanationId, learner.learnerId);
    if (!simulation) continue;
    (simulation.misconceptions ?? []).forEach((misconception, index) => {
      const link = {
        learnerId: learner.learnerId,
        learnerName: learner.name,
        misconceptionIndex: index,
        concept: misconception.concept ?? '',
        description: misconception.description ?? '',
        trigger: stripQuotes(misconception.triggerInExplanation),
      };
      if (!link.trigger) {
        unattributed.push(link);
        return;
      }
      const located = locatePassage(content, link.trigger);
      if (!located) {
        unlocated.push(link);
        return;
      }
      spans.push({ ...located, link });
    });
  }

  // Merge overlapping spans into single findings (sorted by position).
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged = [];
  for (const span of spans) {
    const last = merged[merged.length - 1];
    if (last && span.start < last.end) {
      last.end = Math.max(last.end, span.end);
      last.links.push(span.link);
    } else {
      merged.push({ start: span.start, end: span.end, links: [span.link] });
    }
  }

  const learnerById = new Map((results?.learnerSnapshots ?? []).map((l) => [l.learnerId, l]));
  const findings = merged.map((group, index) => {
    const learnerIds = [...new Set(group.links.map((link) => link.learnerId))];
    const observedAnswers = learnerIds.flatMap((id) =>
      flaggedAnswers(results, explanationId, { learnerId: id, name: learnerById.get(id)?.name ?? '' })
    );
    return {
      id: `finding-${index + 1}`,
      index: index + 1,
      start: group.start,
      end: group.end,
      passage: content.slice(group.start, group.end),
      learnerIds,
      inferredLinks: group.links,
      observedAnswers,
    };
  });
  findings.sort((a, b) => b.learnerIds.length - a.learnerIds.length || a.start - b.start);

  return { explanation: snapshot, content, findings, unlocated, unattributed };
}

/** Splits content into plain and highlighted segments for rendering (positions ascending). */
export function segmentContent(content, findings) {
  const ordered = [...findings].sort((a, b) => a.start - b.start);
  const segments = [];
  let cursor = 0;
  for (const finding of ordered) {
    if (finding.start > cursor) segments.push({ text: content.slice(cursor, finding.start), findingId: null });
    segments.push({ text: content.slice(finding.start, finding.end), findingId: finding.id, index: finding.index });
    cursor = finding.end;
  }
  if (cursor < content.length) segments.push({ text: content.slice(cursor), findingId: null });
  return segments;
}

/**
 * Applies an accepted passage rewrite to a working draft. Only replaces the first verbatim
 * occurrence; returns { content, applied } so callers never silently lose an edit.
 */
export function applyPassageRewrite(draft, originalPassage, revisedPassage) {
  const located = locatePassage(draft, originalPassage);
  if (!located) return { content: draft, applied: false };
  return {
    content: draft.slice(0, located.start) + revisedPassage + draft.slice(located.end),
    applied: true,
  };
}
