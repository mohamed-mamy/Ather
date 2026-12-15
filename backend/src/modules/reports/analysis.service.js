import { resolveExperimentLanguage } from '../../shared/language/language.js';
import mongoose from 'mongoose';
import { aiProviderError, invalidStateError } from '../../shared/errors/app-error.js';
import { SimulationModel } from '../simulations/simulation.model.js';
import { AssessmentModel } from '../assessments/assessment.model.js';
import { ReportModel } from './report.model.js';
import { reportSynthesisOutputSchema } from './report.schemas.js';
import { MOCK_PROVIDER_CAVEAT } from './report.dto.js';

export const REPORT_ANALYSIS_PROMPT_VERSION = 'stage7-report-analysis-v2';
const REPORT_ANALYSIS_TEMPERATURE = 0.2;

export const SCIENTIFIC_SIMULATION_CAVEAT =
  "Ather's results represent AI-supported educational simulations designed to support teaching decisions. They are not conclusive experimental evidence that a teaching method will succeed identically with all real students.";

function roundMean(values) {
  const nums = values.filter((v) => typeof v === 'number' && !Number.isNaN(v));
  if (nums.length === 0) return 0;
  return Math.round(nums.reduce((sum, n) => sum + n, 0) / nums.length);
}

function uniqueStrings(items, max = 25) {
  return [...new Set(items.filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim()))].slice(
    0,
    max
  );
}

export function aggregateRunMetrics({ run, simulations, assessments }) {
  const explanations = run.explanationSnapshots ?? [];
  const learners = run.learnerSnapshots ?? [];

  const simMap = new Map(
    simulations.map((s) => [`${s.explanationId}:${s.learnerId}`, s])
  );
  const assessMap = new Map(
    assessments.map((a) => [`${a.explanationId}:${a.learnerId}`, a])
  );

  // 1. Per-explanation comparison metrics (deterministic means across all learners)
  const explanationComparisons = explanations.map((exp) => {
    const expAssessments = learners
      .map((learner) => assessMap.get(`${exp.explanationId}:${learner.learnerId}`))
      .filter(Boolean);

    return {
      explanationId: exp.explanationId,
      title: exp.title,
      sequence: exp.sequence ?? 0,
      version: exp.version ?? 1,
      understandingScore: roundMean(
        expAssessments.map((a) => a.scores?.conceptualUnderstanding)
      ),
      applicationScore: roundMean(
        expAssessments.map((a) => a.scores?.applicationCorrectness)
      ),
      conceptDistinctionScore: roundMean(
        expAssessments.map((a) => a.scores?.conceptDistinction)
      ),
      transferScore: roundMean(expAssessments.map((a) => a.scores?.transferScore)),
      reasoningQualityScore: roundMean(
        expAssessments.map((a) => a.scores?.reasoningQuality)
      ),
      answerCorrectnessScore: roundMean(
        expAssessments.map((a) => a.scores?.answerCorrectness)
      ),
      overallPerformance: roundMean(expAssessments.map((a) => a.scores?.overall)),
    };
  });

  // Deterministic best explanation by overallPerformance (tie-break by sequence)
  const sortedExplanations = [...explanationComparisons].sort(
    (a, b) => b.overallPerformance - a.overallPerformance || a.sequence - b.sequence
  );
  const bestExplanation = sortedExplanations[0] ?? null;

  const overallResults = {
    explanationsTested: explanations.length,
    learnersParticipated: learners.length,
    bestExplanationId: bestExplanation ? bestExplanation.explanationId : null,
    bestExplanationTitle: bestExplanation ? bestExplanation.title : '',
    bestExplanationOverallScore: bestExplanation ? bestExplanation.overallPerformance : 0,
    averageUnderstandingScore: roundMean(
      explanationComparisons.map((c) => c.understandingScore)
    ),
    averageApplicationScore: roundMean(
      explanationComparisons.map((c) => c.applicationScore)
    ),
    averageConceptDistinctionScore: roundMean(
      explanationComparisons.map((c) => c.conceptDistinctionScore)
    ),
    averageTransferScore: roundMean(explanationComparisons.map((c) => c.transferScore)),
    averageOverallScore: roundMean(
      explanationComparisons.map((c) => c.overallPerformance)
    ),
    keyFindings: [],
  };

  // 2. Per-learner comparisons across explanations
  const learnerComparisons = learners.map((learner) => {
    const outcomesByExplanation = explanations.map((exp) => {
      const sim = simMap.get(`${exp.explanationId}:${learner.learnerId}`);
      const assess = assessMap.get(`${exp.explanationId}:${learner.learnerId}`);

      return {
        explanationId: exp.explanationId,
        explanationTitle: exp.title,
        understandingLevel: assess?.scores?.conceptualUnderstanding ?? 0,
        applicationLevel: assess?.scores?.applicationCorrectness ?? 0,
        conceptDistinctionLevel: assess?.scores?.conceptDistinction ?? 0,
        transferLevel: assess?.scores?.transferScore ?? 0,
        overallScore: assess?.scores?.overall ?? 0,
        understoodConcepts: uniqueStrings(sim?.understoodConcepts ?? []),
        misunderstoodConcepts: uniqueStrings(sim?.misunderstoodConcepts ?? []),
        errorsMade: uniqueStrings(sim?.simulationOutput?.errorsMade ?? []),
        misconceptions: uniqueStrings(
          (sim?.misconceptions ?? []).map((m) =>
            m.description ? `${m.concept}: ${m.description}` : m.concept
          )
        ),
      };
    });

    const bestForLearner = [...outcomesByExplanation].sort(
      (a, b) => b.overallScore - a.overallScore
    )[0] ?? null;

    return {
      learnerId: learner.learnerId,
      learnerName: learner.name,
      cognitiveProfile: learner.cognitiveProfile ?? '',
      bestExplanationId: bestForLearner ? bestForLearner.explanationId : null,
      bestExplanationTitle: bestForLearner ? bestForLearner.explanationTitle : '',
      bestOverallScore: bestForLearner ? bestForLearner.overallScore : 0,
      outcomesByExplanation,
      understoodConcepts: uniqueStrings(
        outcomesByExplanation.flatMap((o) => o.understoodConcepts)
      ),
      misunderstoodConcepts: uniqueStrings(
        outcomesByExplanation.flatMap((o) => o.misunderstoodConcepts)
      ),
      errorsMade: uniqueStrings(outcomesByExplanation.flatMap((o) => o.errorsMade)),
      differenceExplanation: '',
    };
  });

  return {
    overallResults,
    explanationComparisons,
    learnerComparisons,
  };
}

function buildStage7Prompts({
  run,
  overallResults,
  explanationComparisons,
  learnerComparisons,
  assessments,
}) {
  const systemPrompt = [
    'You are the Stage 7 Results Analysis & Recommendation Engine for the Ather virtual educational laboratory.',
    'Synthesize evidence-grounded interpretations, per-explanation analyses, per-learner cross-explanation differences, and practical improvement recommendations strictly from the supplied persisted metrics, simulations, and graded assessments.',
    'Rules:',
    '1. Ground every finding and explanation strictly in the supplied explanation snapshots, simulation data, and assessment outcomes — never invent unsupported claims.',
    '2. Cover every explanationId in explanationAnalyses and every learnerId in learnerDifferenceExplanations.',
    '3. Keep recommendations practical and teacher-actionable (never auto-applied).',
    '4. Return strictly valid JSON with no extra commentary:',
    '{',
    '  "keyFindings": ["string"],',
    '  "strengths": ["string"],',
    '  "weaknesses": ["string"],',
    '  "insights": ["string"],',
    '  "explanationAnalyses": [{ "explanationId": "ObjectId", "strengths": ["string"], "weaknesses": ["string"], "supportingElements": ["string"], "difficultyElements": ["string"], "resultingMisconceptions": ["string"], "benefitedLearnerProfiles": ["string"], "strugglingLearnerProfiles": ["string"] }],',
    '  "learnerDifferenceExplanations": [{ "learnerId": "ObjectId", "differenceExplanation": "string" }],',
    '  "recommendations": [{ "explanationId": "ObjectId or null", "title": "string", "action": "string", "rationale": "string", "targetLearnerProfiles": ["string"], "priority": "high|medium|low" }]',
    '}',
  ].join('\n');

  const userPrompt = JSON.stringify({
    experiment: run.experimentSnapshot,
    overallResults,
    explanationComparisons: explanationComparisons.map((c) => ({
      ...c,
      explanationId: String(c.explanationId),
    })),
    learnerComparisons: learnerComparisons.map((l) => ({
      learnerId: String(l.learnerId),
      learnerName: l.learnerName,
      cognitiveProfile: l.cognitiveProfile,
      bestExplanationTitle: l.bestExplanationTitle,
      bestOverallScore: l.bestOverallScore,
      outcomesByExplanation: l.outcomesByExplanation.map((o) => ({
        explanationId: String(o.explanationId),
        explanationTitle: o.explanationTitle,
        understandingLevel: o.understandingLevel,
        applicationLevel: o.applicationLevel,
        overallScore: o.overallScore,
        understoodConcepts: o.understoodConcepts,
        misunderstoodConcepts: o.misunderstoodConcepts,
        errorsMade: o.errorsMade,
      })),
    })),
    assessmentFeedbackSummaries: assessments.map((a) => ({
      explanationId: String(a.explanationId),
      learnerId: String(a.learnerId),
      overall: a.scores?.overall ?? 0,
      summary: a.feedback?.summary ?? '',
      strengths: a.feedback?.strengths ?? [],
      weaknesses: a.feedback?.weaknesses ?? [],
    })),
  });

  return { systemPrompt, userPrompt };
}

export function createAnalysisService({ aiProvider, config, logger }) {
  const maxOutputTokens = config?.ai?.maxOutputTokens ?? 2048;

  return {
    async analyzeAndPersistReport(run) {
      // Idempotency: if Report already exists for this run, skip AI call on retry
      const existingReport = await ReportModel.findOne({ experimentRunId: run._id }).lean();
      if (existingReport) {
        logger?.info('report.stage7_skipped_existing', {
          runId: String(run._id),
          experimentId: String(run.experimentId),
        });
        return existingReport;
      }

      const expectedPairs =
        (run.explanationSnapshots?.length ?? 0) * (run.learnerSnapshots?.length ?? 0);

      const [simulations, assessments] = await Promise.all([
        SimulationModel.find({ experimentRunId: run._id, status: 'Completed' }).lean(),
        AssessmentModel.find({ experimentRunId: run._id, status: 'Completed' }).lean(),
      ]);

      if (simulations.length < expectedPairs || assessments.length < expectedPairs) {
        throw invalidStateError(
          'Final report analysis requires all simulations and assessments to be completed.'
        );
      }

      const startedAt = Date.now();
      const { overallResults, explanationComparisons, learnerComparisons } =
        aggregateRunMetrics({ run, simulations, assessments });

      const { systemPrompt, userPrompt } = buildStage7Prompts({
        run,
        overallResults,
        explanationComparisons,
        learnerComparisons,
        assessments,
      });

      const { data: synthesis, metadata } = await aiProvider.generateStructured({
        operation: 'report_analysis',
        language: resolveExperimentLanguage(run.experimentSnapshot),
        systemPrompt,
        userPrompt,
        schema: reportSynthesisOutputSchema,
        promptVersion: REPORT_ANALYSIS_PROMPT_VERSION,
        temperature: REPORT_ANALYSIS_TEMPERATURE,
        maxOutputTokens,
        contextMetadata: {
          runId: String(run._id),
          experimentId: String(run.experimentId),
          stage: 'Analyzing',
        },
        mockInput: {
          experimentSnapshot: run.experimentSnapshot,
          overallResults,
          explanationComparisons,
          learnerComparisons,
        },
      });

      const explanationTitleMap = new Map(
        (run.explanationSnapshots ?? []).map((e) => [String(e.explanationId), e.title])
      );
      const analysisByExpId = new Map(
        synthesis.explanationAnalyses.map((item) => [String(item.explanationId), item])
      );
      const learnerDiffById = new Map(
        synthesis.learnerDifferenceExplanations.map((item) => [
          String(item.learnerId),
          item.differenceExplanation,
        ])
      );

      const explanationAnalyses = (run.explanationSnapshots ?? []).map((exp) => {
        const expIdStr = String(exp.explanationId);
        const matched = analysisByExpId.get(expIdStr);
        if (!matched) {
          throw aiProviderError('Report analysis omitted an explanation snapshot.');
        }
        return {
          explanationId: new mongoose.Types.ObjectId(expIdStr),
          title: exp.title,
          strengths: matched.strengths,
          weaknesses: matched.weaknesses,
          supportingElements: matched.supportingElements,
          difficultyElements: matched.difficultyElements,
          resultingMisconceptions: matched.resultingMisconceptions,
          benefitedLearnerProfiles: matched.benefitedLearnerProfiles,
          strugglingLearnerProfiles: matched.strugglingLearnerProfiles,
        };
      });

      const enrichedLearnerComparisons = learnerComparisons.map((learner) => {
        const diff = learnerDiffById.get(String(learner.learnerId));
        if (!diff) {
          throw aiProviderError('Report analysis omitted a virtual learner explanation.');
        }
        return {
          ...learner,
          differenceExplanation: diff,
        };
      });

      const recommendations = synthesis.recommendations.map((rec) => {
        const validExpId =
          rec.explanationId && explanationTitleMap.has(String(rec.explanationId))
            ? new mongoose.Types.ObjectId(String(rec.explanationId))
            : null;
        return {
          explanationId: validExpId,
          explanationTitle: validExpId ? explanationTitleMap.get(String(validExpId)) : '',
          title: rec.title,
          action: rec.action,
          rationale: rec.rationale,
          targetLearnerProfiles: rec.targetLearnerProfiles,
          priority: rec.priority,
        };
      });

      const generatedAt = new Date();
      const reportPayload = {
        experimentRunId: run._id,
        experimentId: run.experimentId,
        runNumber: run.runNumber,
        experimentTitle: run.experimentSnapshot.title,
        concept: run.experimentSnapshot.concept,
        subject: run.experimentSnapshot.subject,
        educationLevel: run.experimentSnapshot.educationLevel,
        overallResults: {
          ...overallResults,
          keyFindings: synthesis.keyFindings,
        },
        explanationComparisons,
        explanationAnalyses,
        learnerComparisons: enrichedLearnerComparisons,
        strengths: synthesis.strengths,
        weaknesses: synthesis.weaknesses,
        insights: synthesis.insights,
        recommendations,
        scientificCaveat: metadata.provider === 'mock' ? MOCK_PROVIDER_CAVEAT : SCIENTIFIC_SIMULATION_CAVEAT,
        generationMetadata: metadata,
        generatedAt,
      };

      const persistedReport = await ReportModel.findOneAndUpdate(
        { experimentRunId: run._id },
        { $setOnInsert: reportPayload },
        { upsert: true, new: true }
      ).lean();

      logger?.info('report.stage7_generated', {
        runId: String(run._id),
        experimentId: String(run.experimentId),
        durationMs: Date.now() - startedAt,
        bestExplanationOverallScore: overallResults.bestExplanationOverallScore,
        recommendationCount: recommendations.length,
        provider: metadata.provider,
        model: metadata.model,
      });

      return persistedReport;
    },
  };
}
