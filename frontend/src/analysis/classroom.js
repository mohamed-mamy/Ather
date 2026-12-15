import { assessmentFor, isScore, simulationFor } from './metrics.js';

/**
 * Per-learner view model for the Virtual Classroom, built only from persisted run evidence.
 */
export function buildClassroom(results) {
  const explanations = results?.explanationSnapshots ?? [];
  return (results?.learnerSnapshots ?? []).map((learner, visualIndex) => {
    const outcomes = explanations.map((explanation) => {
      const assessment = assessmentFor(results, explanation.explanationId, learner.learnerId);
      const simulation = simulationFor(results, explanation.explanationId, learner.learnerId);
      const gradeById = new Map((assessment?.scores?.perQuestion ?? []).map((g) => [g.questionId, g]));
      const answerById = new Map((assessment?.answers ?? []).map((a) => [a.questionId, a]));
      const answers = (assessment?.questions ?? []).map((question) => ({
        questionId: question.questionId,
        type: question.type,
        difficulty: question.difficulty,
        objective: question.objective,
        prompt: question.prompt,
        responseText: answerById.get(question.questionId)?.responseText ?? null,
        reflectsMisconception: Boolean(answerById.get(question.questionId)?.reflectsMisconception),
        score: isScore(gradeById.get(question.questionId)?.score) ? gradeById.get(question.questionId).score : null,
        correctness: gradeById.get(question.questionId)?.correctness ?? null,
        rationale: gradeById.get(question.questionId)?.rationale ?? '',
      }));
      return {
        explanationId: explanation.explanationId,
        title: explanation.title,
        version: explanation.version ?? 1,
        complete: Boolean(assessment?.scores && isScore(assessment.scores.overall)),
        scores: assessment?.scores ?? null,
        answers,
        errorsMade: simulation?.simulationOutput?.errorsMade ?? [],
        misconceptions: simulation?.misconceptions ?? [],
        keyIdeas: simulation?.simulationOutput?.keyIdeaUnderstanding ?? [],
        understood: simulation?.understoodConcepts ?? [],
        misunderstood: simulation?.misunderstoodConcepts ?? [],
        feedback: assessment?.feedback ?? null,
      };
    });
    const scored = outcomes.filter((o) => o.complete);
    const best = scored.reduce((top, o) => (!top || o.scores.overall > top.scores.overall ? o : top), null);
    return {
      learnerId: learner.learnerId,
      name: learner.name,
      visualIndex,
      description: learner.description ?? '',
      cognitiveProfile: learner.cognitiveProfile ?? '',
      learningBehavior: learner.learningBehavior ?? '',
      strengths: learner.strengths ?? [],
      weaknesses: learner.weaknesses ?? [],
      outcomes,
      best: best ? { explanationId: best.explanationId, title: best.title, overall: best.scores.overall } : null,
      complete: outcomes.length > 0 && outcomes.every((o) => o.complete),
    };
  });
}
