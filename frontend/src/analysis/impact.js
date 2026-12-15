import { RUBRIC_METRICS, assessmentFor, isScore, mean, normalizeKey, round1 } from './metrics.js';

// A change smaller than this (in rubric points) rounds to 0.0 and is reported as "unchanged".
export const UNCHANGED_EPSILON = 0.05;

export function classifyDelta(delta) {
  if (delta === null || delta === undefined || !Number.isFinite(delta)) return 'unavailable';
  if (Math.abs(delta) < UNCHANGED_EPSILON) return 'unchanged';
  return delta > 0 ? 'improved' : 'declined';
}

function sideInfo(results, explanationId) {
  const snapshot = (results?.explanationSnapshots ?? []).find(
    (item) => item.explanationId === explanationId
  );
  return {
    runId: results?.runId ?? null,
    runNumber: results?.runNumber ?? null,
    explanationId,
    explanation: snapshot ?? null,
  };
}

function learnersWithScores(results, explanationId) {
  const map = new Map();
  for (const learner of results?.learnerSnapshots ?? []) {
    const assessment = assessmentFor(results, explanationId, learner.learnerId);
    if (assessment?.scores && isScore(assessment.scores.overall)) {
      map.set(learner.learnerId, { learner, scores: assessment.scores });
    }
  }
  return map;
}

/**
 * Compares two (run, explanation) result sets using persisted rubric scores only.
 * Metrics are means over the learners present in BOTH sides (equivalent learner configuration);
 * every condition difference is returned explicitly so the UI can disclose it.
 */
export function computeImpact(baseline, comparison) {
  const base = sideInfo(baseline.results, baseline.explanationId);
  const comp = sideInfo(comparison.results, comparison.explanationId);
  const sameRun = Boolean(base.runId) && base.runId === comp.runId;

  const baseScores = learnersWithScores(baseline.results, baseline.explanationId);
  const compScores = learnersWithScores(comparison.results, comparison.explanationId);
  const sharedIds = [...baseScores.keys()].filter((id) => compScores.has(id));

  const nameOf = (results, id) =>
    (results?.learnerSnapshots ?? []).find((l) => l.learnerId === id)?.name ?? null;
  const anyName = (id) => nameOf(baseline.results, id) ?? nameOf(comparison.results, id) ?? id;
  const baseLearnerIds = (baseline.results?.learnerSnapshots ?? []).map((l) => l.learnerId);
  const compLearnerIds = (comparison.results?.learnerSnapshots ?? []).map((l) => l.learnerId);

  const baseObjectives = (baseline.results?.experimentSnapshot?.learningObjectives ?? []).map(normalizeKey);
  const compObjectives = (comparison.results?.experimentSnapshot?.learningObjectives ?? []).map(normalizeKey);
  const objectivesChanged =
    baseObjectives.length !== compObjectives.length ||
    baseObjectives.some((value, index) => value !== compObjectives[index]);

  const conditions = {
    sameRun,
    sharedLearnerCount: sharedIds.length,
    baselineOnlyLearners: baseLearnerIds
      .filter((id) => !compLearnerIds.includes(id))
      .map(anyName),
    comparisonOnlyLearners: compLearnerIds
      .filter((id) => !baseLearnerIds.includes(id))
      .map(anyName),
    // Learners present in both runs but without a graded assessment on one side
    excludedLearners: [...new Set([...baseScores.keys(), ...compScores.keys()])]
      .filter((id) => !sharedIds.includes(id))
      .map(anyName),
    objectivesChanged: !sameRun && objectivesChanged,
    simulatedOnly: true,
  };

  const metrics = RUBRIC_METRICS.map(({ key, field }) => {
    const baseMean = mean(sharedIds.map((id) => baseScores.get(id).scores[field]));
    const compMean = mean(sharedIds.map((id) => compScores.get(id).scores[field]));
    const delta = baseMean !== null && compMean !== null ? compMean - baseMean : null;
    const relativePercent = delta !== null && baseMean > 0 ? (delta / baseMean) * 100 : null;
    return {
      key,
      baseline: round1(baseMean),
      comparison: round1(compMean),
      delta: round1(delta),
      relativePercent: round1(relativePercent),
      outcome: classifyDelta(delta === null ? null : round1(delta)),
    };
  });

  const learners = sharedIds.map((id) => {
    const b = baseScores.get(id);
    const c = compScores.get(id);
    const perMetric = RUBRIC_METRICS.map(({ key, field }) => {
      const delta = isScore(b.scores[field]) && isScore(c.scores[field]) ? c.scores[field] - b.scores[field] : null;
      return {
        key,
        baseline: isScore(b.scores[field]) ? b.scores[field] : null,
        comparison: isScore(c.scores[field]) ? c.scores[field] : null,
        delta: round1(delta),
        outcome: classifyDelta(delta === null ? null : round1(delta)),
      };
    });
    const overall = perMetric.find((m) => m.key === 'overall');
    return {
      learnerId: id,
      name: b.learner.name,
      overall,
      metrics: perMetric,
    };
  });

  const summary = learners.reduce(
    (acc, learner) => {
      if (learner.overall.outcome in acc) acc[learner.overall.outcome] += 1;
      return acc;
    },
    { improved: 0, declined: 0, unchanged: 0 }
  );

  return { baseline: base, comparison: comp, conditions, metrics, learners, summary };
}

/**
 * Picks a sensible default pair. Prefers a parent → derived version tested in the SAME run
 * (controlled), then a derived version whose parent was tested in an earlier completed run,
 * then the first two explanations of the current run. Returns null if nothing comparable exists.
 */
export function defaultImpactPair({ currentResults, explanations = [], otherRuns = [] }) {
  const tested = new Set((currentResults?.explanationSnapshots ?? []).map((e) => e.explanationId));
  const derived = explanations.filter((e) => e.derivedFrom?.explanationId && tested.has(e.id));
  for (const child of derived) {
    if (tested.has(child.derivedFrom.explanationId)) {
      return {
        baseline: { runId: currentResults.runId, explanationId: child.derivedFrom.explanationId },
        comparison: { runId: currentResults.runId, explanationId: child.id },
      };
    }
  }
  for (const child of derived) {
    const parentRun = otherRuns.find(
      (run) =>
        run.status === 'Completed' &&
        run.id !== currentResults.runId &&
        (run.explanations ?? []).some((e) => e.explanationId === child.derivedFrom.explanationId)
    );
    if (parentRun) {
      return {
        baseline: { runId: parentRun.id, explanationId: child.derivedFrom.explanationId },
        comparison: { runId: currentResults.runId, explanationId: child.id },
      };
    }
  }
  const snapshots = currentResults?.explanationSnapshots ?? [];
  if (snapshots.length >= 2) {
    return {
      baseline: { runId: currentResults.runId, explanationId: snapshots[0].explanationId },
      comparison: { runId: currentResults.runId, explanationId: snapshots[1].explanationId },
    };
  }
  return null;
}
