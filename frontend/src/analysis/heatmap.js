import { assessmentFor, isScore, mean, normalizeKey, round1, scoreBand, simulationFor } from './metrics.js';

export const ATTENTION_THRESHOLD = 60;
const IDEA_LEVEL_ORDER = ['strong', 'partial', 'weak', 'none'];

function objectiveRows(results, explanationId) {
  const rows = [];
  const seen = new Set();
  const add = (label) => {
    const key = normalizeKey(label);
    if (!key || seen.has(key)) return;
    seen.add(key);
    rows.push({ key, label: String(label).trim() });
  };
  (results?.experimentSnapshot?.learningObjectives ?? []).forEach(add);
  for (const assessment of results?.assessments ?? []) {
    if (assessment.explanationId !== explanationId) continue;
    for (const question of assessment.questions ?? []) add(question.objective);
  }
  return rows;
}

function objectiveCell(results, explanationId, learner, row) {
  const assessment = assessmentFor(results, explanationId, learner.learnerId);
  if (!assessment) {
    return { state: 'missing', reason: 'noAssessment', value: null, band: 'missing', evidence: [] };
  }
  const questions = (assessment.questions ?? []).filter((q) => normalizeKey(q.objective) === row.key);
  if (questions.length === 0) {
    return { state: 'missing', reason: 'noEvidence', value: null, band: 'missing', evidence: [] };
  }
  const gradeById = new Map((assessment.scores?.perQuestion ?? []).map((g) => [g.questionId, g]));
  const answerById = new Map((assessment.answers ?? []).map((a) => [a.questionId, a]));
  const evidence = questions.map((question) => {
    const grade = gradeById.get(question.questionId) ?? null;
    const answer = answerById.get(question.questionId) ?? null;
    return {
      questionId: question.questionId,
      type: question.type,
      difficulty: question.difficulty,
      prompt: question.prompt,
      responseText: answer?.responseText ?? null,
      reflectsMisconception: Boolean(answer?.reflectsMisconception),
      score: isScore(grade?.score) ? grade.score : null,
      correctness: grade?.correctness ?? null,
      rationale: grade?.rationale ?? '',
    };
  });
  const scored = evidence.filter((item) => item.score !== null);
  const unscoredCount = evidence.length - scored.length;
  if (scored.length === 0) {
    return { state: 'missing', reason: 'incomplete', value: null, band: 'missing', evidence, unscoredCount };
  }
  const value = round1(mean(scored.map((item) => item.score)));
  return {
    state: unscoredCount > 0 ? 'partial' : 'scored',
    reason: unscoredCount > 0 ? 'incomplete' : null,
    value,
    band: scoreBand(value),
    evidence,
    unscoredCount,
  };
}

function ideaRows(results, explanationId) {
  const rows = [];
  const seen = new Set();
  for (const learner of results?.learnerSnapshots ?? []) {
    const simulation = simulationFor(results, explanationId, learner.learnerId);
    for (const item of simulation?.simulationOutput?.keyIdeaUnderstanding ?? []) {
      const key = normalizeKey(item.idea);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      rows.push({ key, label: String(item.idea).trim() });
    }
  }
  return rows;
}

function ideaCell(results, explanationId, learner, row) {
  const simulation = simulationFor(results, explanationId, learner.learnerId);
  if (!simulation) {
    return { state: 'missing', reason: 'noSimulation', value: null, level: null, band: 'missing', evidence: [] };
  }
  const rating = (simulation.simulationOutput?.keyIdeaUnderstanding ?? []).find(
    (item) => normalizeKey(item.idea) === row.key
  );
  if (!rating || !IDEA_LEVEL_ORDER.includes(rating.level)) {
    return { state: 'missing', reason: 'notRated', value: null, level: null, band: 'missing', evidence: [] };
  }
  const band = rating.level === 'strong' ? 'strong' : rating.level === 'partial' ? 'developing' : 'weak';
  return {
    state: 'rated',
    reason: null,
    value: null, // the simulation produces a qualitative level, never a number
    level: rating.level,
    band,
    evidence: [{ kind: 'simulation', text: rating.evidence ?? '' }],
  };
}

/**
 * Builds an evidence-traceable understanding matrix for ONE explanation of a run.
 * mode 'objectives' → numeric means of graded questions per objective.
 * mode 'ideas'      → qualitative key-idea levels from the simulation (no numbers).
 */
export function buildHeatmap(results, explanationId, mode = 'objectives') {
  const learners = (results?.learnerSnapshots ?? []).map((l) => ({ learnerId: l.learnerId, name: l.name }));
  const rows = mode === 'ideas' ? ideaRows(results, explanationId) : objectiveRows(results, explanationId);
  const cellFn = mode === 'ideas' ? ideaCell : objectiveCell;

  const matrix = rows.map((row) => {
    const cells = learners.map((learner) => ({ learnerId: learner.learnerId, ...cellFn(results, explanationId, learner, row) }));
    let rowMean = null;
    let needsAttention = false;
    if (mode === 'ideas') {
      const rated = cells.filter((cell) => cell.state === 'rated');
      const weak = rated.filter((cell) => cell.level === 'weak' || cell.level === 'none');
      needsAttention = rated.length > 0 && weak.length > rated.length / 2;
    } else {
      rowMean = round1(mean(cells.map((cell) => cell.value)));
      needsAttention = rowMean !== null && rowMean < ATTENTION_THRESHOLD;
    }
    return { ...row, cells, rowMean, needsAttention };
  });

  const allCells = matrix.flatMap((row) => row.cells);
  return {
    mode,
    explanationId,
    learners,
    rows: matrix,
    attention: matrix.filter((row) => row.needsAttention),
    coverage: {
      total: allCells.length,
      withEvidence: allCells.filter((cell) => cell.state !== 'missing').length,
      missing: allCells.filter((cell) => cell.state === 'missing').length,
    },
  };
}
