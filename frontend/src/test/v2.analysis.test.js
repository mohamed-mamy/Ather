import { describe, expect, it } from 'vitest';
import { classifyDelta, computeImpact, defaultImpactPair } from '../analysis/impact.js';
import { buildHeatmap } from '../analysis/heatmap.js';
import { applyPassageRewrite, buildXray, locatePassage, segmentContent } from '../analysis/xray.js';
import { buildClassroom } from '../analysis/classroom.js';
import { formatScore, formatSigned, mean, scoreBand } from '../analysis/metrics.js';
import { buildDemoDataset, deriveRubric } from '../demo/demoData.js';

const demo = buildDemoDataset('en');
const { V1, V2 } = demo.ids;
const r = demo.results;

describe('metrics helpers', () => {
  it('ignores invalid values and formats signed deltas', () => {
    expect(mean([10, 20, null, undefined, NaN, 120, -1])).toBe(15);
    expect(mean([])).toBeNull();
    expect(formatScore(72.5)).toBe('72.5');
    expect(formatScore(72)).toBe('72');
    expect(formatScore(null)).toBe('—');
    expect(formatSigned(15.67)).toBe('+15.7');
    expect(formatSigned(-20)).toBe('−20');
    expect(formatSigned(0.04)).toBe('0');
    expect(scoreBand(75)).toBe('strong');
    expect(scoreBand(74.9)).toBe('developing');
    expect(scoreBand(49)).toBe('weak');
    expect(scoreBand(null)).toBe('missing');
  });

  it('demo rubric aggregates are derived from the per-question grades', () => {
    // Maya v1 grades: q1 80, q2 70, q3 35, q4 72, q5 65
    expect(deriveRubric([80, 70, 35, 72, 65])).toEqual({
      overall: 64, // 322 / 5 = 64.4
      answerCorrectness: 64,
      conceptualUnderstanding: 80, // q1
      applicationCorrectness: 70, // q2
      conceptDistinction: 54, // (35 + 72) / 2 = 53.5 → 54
      reasoningQuality: 65, // q5
      transferScore: 68, // (70 + 65) / 2 = 67.5 → 68
    });
  });
});

describe('ATHER Impact calculations', () => {
  it('computes controlled same-run deltas over shared learners (independently verified)', () => {
    const impact = computeImpact({ results: r, explanationId: V1 }, { results: r, explanationId: V2 });
    expect(impact.conditions.sameRun).toBe(true);
    expect(impact.conditions.sharedLearnerCount).toBe(3);
    expect(impact.conditions.objectivesChanged).toBe(false);

    const metric = (key) => impact.metrics.find((m) => m.key === key);
    // Overall per learner — v1: Maya 64, Omar 54 (271/5=54.2), Lian 73 (365/5)
    //                       v2: Maya 82 (412/5=82.4), Omar 78 (390/5), Lian 78 (392/5=78.4)
    const baseOverall = (64 + 54 + 73) / 3;
    const compOverall = (82 + 78 + 78) / 3;
    expect(metric('overall').baseline).toBe(Math.round(baseOverall * 10) / 10); // 63.7
    expect(metric('overall').comparison).toBe(Math.round(compOverall * 10) / 10); // 79.3
    expect(metric('overall').delta).toBe(Math.round((compOverall - baseOverall) * 10) / 10); // 15.7
    expect(metric('overall').relativePercent).toBe(
      Math.round(((compOverall - baseOverall) / baseOverall) * 1000) / 10
    ); // 24.6
    expect(metric('overall').outcome).toBe('improved');

    // Application = q2 only: v1 [70, 40, 82] → 64, v2 [80, 86, 62] → 76
    expect(metric('application')).toMatchObject({ baseline: 64, comparison: 76, delta: 12, outcome: 'improved' });
    // Understanding = q1: v1 [80, 68, 85] → 77.7, v2 [88, 78, 86] → 84
    expect(metric('understanding')).toMatchObject({ baseline: 77.7, comparison: 84, delta: 6.3 });
    // Transfer = mean(q2, q5) rounded per learner: v1 [68, 49, 79] → 65.3, v2 [79, 78, 71] → 76
    expect(metric('transfer')).toMatchObject({ baseline: 65.3, comparison: 76, delta: 10.7 });

    const lian = impact.learners.find((l) => l.name === 'Lian');
    expect(lian.overall).toMatchObject({ baseline: 73, comparison: 78, delta: 5, outcome: 'improved' });
    expect(lian.metrics.find((m) => m.key === 'application')).toMatchObject({ baseline: 82, comparison: 62, delta: -20, outcome: 'declined' });
    expect(lian.metrics.find((m) => m.key === 'transfer')).toMatchObject({ delta: -8, outcome: 'declined' });
    expect(impact.summary).toEqual({ improved: 3, declined: 0, unchanged: 0 });
  });

  it('classifies unchanged, discloses cross-run condition differences and excludes unshared learners', () => {
    expect(classifyDelta(0.04)).toBe('unchanged');
    expect(classifyDelta(-0.05)).toBe('declined');
    expect(classifyDelta(null)).toBe('unavailable');

    const other = structuredClone(r);
    other.runId = 'other-run';
    other.experimentSnapshot.learningObjectives = ['Changed objective'];
    // Remove Omar from the comparison run and add a learner that only exists there
    other.learnerSnapshots = other.learnerSnapshots.filter((l) => l.name !== 'Omar');
    other.learnerSnapshots.push({ learnerId: 'new-learner', name: 'Noor' });
    // Make Maya's comparison identical to her baseline → unchanged
    const mayaV1 = r.assessments.find((a) => a.explanationId === V1 && a.learnerId.includes('maya'));
    other.assessments = other.assessments.map((a) =>
      a.explanationId === V2 && a.learnerId.includes('maya') ? { ...a, scores: structuredClone(mayaV1.scores) } : a
    );

    const impact = computeImpact({ results: r, explanationId: V1 }, { results: other, explanationId: V2 });
    expect(impact.conditions.sameRun).toBe(false);
    expect(impact.conditions.sharedLearnerCount).toBe(2);
    expect(impact.conditions.baselineOnlyLearners).toEqual(['Omar']);
    expect(impact.conditions.comparisonOnlyLearners).toEqual(['Noor']);
    expect(impact.conditions.objectivesChanged).toBe(true);
    const maya = impact.learners.find((l) => l.name === 'Maya');
    expect(maya.overall).toMatchObject({ delta: 0, outcome: 'unchanged' });
    // Overall over shared learners only: base (64 + 73) / 2, comparison (64 + 78) / 2
    expect(impact.metrics[0]).toMatchObject({ baseline: 68.5, comparison: 71, delta: 2.5 });
    expect(impact.summary).toEqual({ improved: 1, declined: 0, unchanged: 1 });
  });

  it('reports unavailable metrics when no learner is shared', () => {
    const other = structuredClone(r);
    other.runId = 'x';
    other.learnerSnapshots = [{ learnerId: 'z', name: 'Z' }];
    const impact = computeImpact({ results: r, explanationId: V1 }, { results: other, explanationId: V2 });
    expect(impact.conditions.sharedLearnerCount).toBe(0);
    expect(impact.metrics.every((m) => m.outcome === 'unavailable' && m.delta === null)).toBe(true);
  });

  it('picks parent → derived pairs in the same run first', () => {
    expect(defaultImpactPair({ currentResults: r, explanations: demo.explanations })).toEqual({
      baseline: { runId: r.runId, explanationId: V1 },
      comparison: { runId: r.runId, explanationId: V2 },
    });
    const single = { ...r, explanationSnapshots: [r.explanationSnapshots[1]] };
    expect(
      defaultImpactPair({
        currentResults: single,
        explanations: demo.explanations,
        otherRuns: [{ id: 'run-1', status: 'Completed', explanations: [{ explanationId: V1 }] }],
      })
    ).toEqual({ baseline: { runId: 'run-1', explanationId: V1 }, comparison: { runId: r.runId, explanationId: V2 } });
    expect(defaultImpactPair({ currentResults: { ...single, runId: 'a' }, explanations: [] })).toBeNull();
  });
});

describe('ATHER Heatmap evidence mapping', () => {
  it('maps objective cells to the mean of the graded questions that target them', () => {
    const map = buildHeatmap(r, V1, 'objectives');
    expect(map.rows).toHaveLength(3);
    const [o1, o2, o3] = map.rows;
    const cell = (row, name) => row.cells[map.learners.findIndex((l) => l.name === name)];
    // Objective 1 ← q1 + q5. Maya (80 + 65) / 2 = 72.5
    expect(cell(o1, 'Maya')).toMatchObject({ state: 'scored', value: 72.5, band: 'developing' });
    expect(cell(o1, 'Maya').evidence.map((e) => e.questionId)).toEqual(['q1-A', 'q5-A']);
    // Objective 2 ← q2 + q4. Omar (40 + 45) / 2 = 42.5
    expect(cell(o2, 'Omar')).toMatchObject({ value: 42.5, band: 'weak' });
    // Objective 3 ← q3. Maya 35, Omar 60, Lian 42 → row mean 45.7 → needs attention
    expect(o3.cells.map((c) => c.value)).toEqual([35, 60, 42]);
    expect(o3.rowMean).toBe(45.7);
    expect(o3.needsAttention).toBe(true);
    expect(o1.rowMean).toBe(72); // (72.5 + 63 + 80.5) / 3
    expect(o2.rowMean).toBe(64.8); // (71 + 42.5 + 81) / 3 = 64.83
    expect(map.attention.map((row) => row.label)).toEqual([o3.label]);
    // Every cell's evidence answers match the stored answers verbatim
    const omarAssessment = r.assessments.find((a) => a.explanationId === V1 && a.learnerId.includes('omar'));
    expect(cell(o2, 'Omar').evidence[0].responseText).toBe(omarAssessment.answers[1].responseText);
  });

  it('reports missing, incomplete and unrated cells explicitly instead of inventing values', () => {
    const data = structuredClone(r);
    // Lian: no assessment at all for V1
    data.assessments = data.assessments.filter((a) => !(a.explanationId === V1 && a.learnerId.includes('lian')));
    // Maya: q3 grade missing → objective 3 has no scored question
    const maya = data.assessments.find((a) => a.explanationId === V1 && a.learnerId.includes('maya'));
    maya.scores.perQuestion = maya.scores.perQuestion.filter((g) => g.questionId !== 'q3-A');
    // Omar: q5 grade missing → objective 1 partially graded
    const omar = data.assessments.find((a) => a.explanationId === V1 && a.learnerId.includes('omar'));
    omar.scores.perQuestion = omar.scores.perQuestion.filter((g) => g.questionId !== 'q5-A');
    data.experimentSnapshot.learningObjectives.push('An objective no question targets');

    const map = buildHeatmap(data, V1, 'objectives');
    const idx = (name) => map.learners.findIndex((l) => l.name === name);
    expect(map.rows[0].cells[idx('Lian')]).toMatchObject({ state: 'missing', reason: 'noAssessment', value: null });
    expect(map.rows[2].cells[idx('Maya')]).toMatchObject({ state: 'missing', reason: 'incomplete', value: null });
    expect(map.rows[0].cells[idx('Omar')]).toMatchObject({ state: 'partial', value: 68, unscoredCount: 1 });
    expect(map.rows[3].cells.every((c) => c.reason === 'noEvidence' || c.reason === 'noAssessment')).toBe(true);
    expect(map.rows[3].rowMean).toBeNull();
    expect(map.rows[3].needsAttention).toBe(false);
    expect(map.coverage.missing).toBeGreaterThan(0);
  });

  it('uses qualitative simulation levels (no numbers) in key-idea mode', () => {
    const map = buildHeatmap(r, V1, 'ideas');
    expect(map.rows).toHaveLength(3);
    expect(map.rows.flatMap((row) => row.cells).every((c) => c.value === null)).toBe(true);
    // Idea 3 (denominator): Maya weak, Omar partial, Lian weak → majority weak → attention
    expect(map.rows[2].cells.map((c) => c.level)).toEqual(['weak', 'partial', 'weak']);
    expect(map.rows[2].needsAttention).toBe(true);
    expect(map.rows[0].needsAttention).toBe(false);
    const noSim = { ...r, simulations: [] };
    expect(buildHeatmap(noSim, V1, 'ideas').rows).toHaveLength(0);
  });
});

describe('ATHER X-Ray evidence tracing', () => {
  it('locates only verbatim passages and separates observed from inferred evidence', () => {
    const xray = buildXray(r, V1);
    expect(xray.findings).toHaveLength(2);
    const [denominator, scaleRule] = xray.findings;
    expect(denominator.passage).toBe('A larger denominator means more pieces, so the fraction is bigger');
    expect(denominator.inferredLinks.map((l) => l.learnerName).sort()).toEqual(['Lian', 'Maya']);
    // Observed: the q3 answers graded below 50 for Maya (35) and Lian (42)
    expect(denominator.observedAnswers.map((a) => [a.learnerName, a.questionId, a.score])).toEqual([
      ['Maya', 'q3-A', 35],
      ['Lian', 'q3-A', 42],
    ]);
    expect(scaleRule.passage).toBe('multiply the numbers by the same value');
    expect(scaleRule.observedAnswers.map((a) => a.score)).toEqual([40, 45]);
    // Offsets point at the real text
    expect(xray.content.slice(scaleRule.start, scaleRule.end)).toBe(scaleRule.passage);
    // Paraphrased trigger is reported as unlocated; empty trigger as unattributed
    expect(xray.unlocated.map((l) => l.trigger)).toEqual(['fractions with big numbers are bigger']);
    expect(xray.unattributed.map((l) => l.learnerName)).toEqual(['Omar']);
  });

  it('matches whitespace/case/quote variations but never paraphrases; merges overlapping spans', () => {
    expect(locatePassage('Multiply  the\nnumbers by two.', '“multiply the numbers”')).toEqual({ start: 0, end: 21 });
    expect(locatePassage('abc', 'ab')).toBeNull();
    expect(locatePassage('Multiply the numbers by two.', 'multiply numbers')).toBeNull();
    const data = structuredClone(r);
    const maya = data.simulations.find((s) => s.explanationId === V1 && s.learnerId.includes('maya'));
    maya.misconceptions.push({ concept: 'x', description: 'overlap', triggerInExplanation: 'means more pieces, so the fraction is bigger. Practice' });
    const xray = buildXray(data, V1);
    const merged = xray.findings.find((f) => f.passage.startsWith('A larger denominator'));
    expect(merged.passage).toBe('A larger denominator means more pieces, so the fraction is bigger. Practice');
    expect(merged.inferredLinks).toHaveLength(3);
  });

  it('segments content losslessly and applies accepted rewrites to a draft only', () => {
    const xray = buildXray(r, V1);
    const segments = segmentContent(xray.content, xray.findings);
    expect(segments.map((s) => s.text).join('')).toBe(xray.content);
    expect(segments.filter((s) => s.findingId)).toHaveLength(2);

    const original = xray.content;
    const result = applyPassageRewrite(original, 'multiply the numbers by the same value', 'multiply both parts');
    expect(result.applied).toBe(true);
    expect(result.content).toContain('multiply both parts');
    expect(original).toBe(r.explanationSnapshots[0].content); // source untouched
    expect(applyPassageRewrite(result.content, 'multiply the numbers by the same value', 'x').applied).toBe(false);
  });

  it('works on Arabic demo content with verbatim Arabic passages', () => {
    const ar = buildDemoDataset('ar');
    const xray = buildXray(ar.results, ar.ids.V1);
    expect(xray.findings.map((f) => f.passage).sort()).toEqual(
      ['المقام الأكبر يعني قطعًا أكثر، لذلك يكون الكسر أكبر', 'اضرب الأعداد في القيمة نفسها'].sort()
    );
    const v2 = buildXray(ar.results, ar.ids.V2);
    expect(v2.findings).toHaveLength(1);
    expect(v2.findings[0].observedAnswers).toHaveLength(1);
  });
});

describe('Virtual Classroom view model', () => {
  it('reflects each learner’s actual per-explanation results', () => {
    const classroom = buildClassroom(r);
    expect(classroom.map((l) => l.name)).toEqual(['Maya', 'Omar', 'Lian']);
    const omar = classroom[1];
    expect(omar.outcomes.map((o) => o.scores.overall)).toEqual([54, 78]);
    expect(omar.best).toMatchObject({ explanationId: V2, overall: 78 });
    expect(omar.outcomes[0].answers.filter((a) => a.correctness === 'incorrect').map((a) => a.questionId)).toEqual(['q2-A', 'q4-A']);
    expect(omar.outcomes[0].misconceptions).toHaveLength(2);
    expect(omar.complete).toBe(true);
    const partial = buildClassroom({ ...r, assessments: r.assessments.slice(1) });
    expect(partial[0].complete).toBe(false);
    expect(partial[0].outcomes[0].complete).toBe(false);
  });
});
