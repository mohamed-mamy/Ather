import { resolveExperimentLanguage } from '../../shared/language/language.js';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { aiProviderError } from '../../shared/errors/app-error.js';
import { ExperimentRunModel } from '../runs/experiment-run.model.js';
import { conceptAnalysisOutputSchema } from './simulation.schemas.js';

export const CONCEPT_ANALYSIS_PROMPT_VERSION = 'stage1-concept-analysis-v2';
const CONCEPT_ANALYSIS_TEMPERATURE = 0.2;

export function buildConceptAnalysisCacheKey({
  experimentSnapshot,
  explanationSnapshots,
  provider,
  model,
  promptVersion = CONCEPT_ANALYSIS_PROMPT_VERSION,
  temperature = CONCEPT_ANALYSIS_TEMPERATURE,
  maxOutputTokens,
}) {
  const payload = {
    provider,
    model,
    promptVersion,
    temperature,
    maxOutputTokens,
    experiment: {
      // Analyses are language-specific: never reuse an Arabic analysis for an English run.
      language: resolveExperimentLanguage(experimentSnapshot),
      subject: experimentSnapshot.subject,
      educationLevel: experimentSnapshot.educationLevel,
      concept: experimentSnapshot.concept,
      description: experimentSnapshot.description ?? '',
      learningObjectives: experimentSnapshot.learningObjectives ?? [],
      prerequisites: experimentSnapshot.prerequisites ?? [],
    },
    explanations: (explanationSnapshots ?? []).map((exp) => ({
      explanationId: String(exp.explanationId),
      title: exp.title,
      content: exp.content,
      examples: exp.examples ?? [],
      analogies: exp.analogies ?? [],
      teachingMethod: exp.teachingMethod ?? '',
      sequence: exp.sequence ?? 0,
      version: exp.version ?? 1,
    })),
  };

  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function buildPrompts(experimentSnapshot, explanationSnapshots) {
  const systemPrompt = [
    'You are the Stage 1 Concept & Explanation Analysis engine for the Ather virtual educational laboratory.',
    'Analyze the provided academic concept, learning objectives, prerequisites, and teacher explanations.',
    'Return strictly valid JSON matching this exact shape with no extra commentary:',
    '{',
    '  "keyIdeas": ["string"],',
    '  "requiredInformation": ["string"],',
    '  "targetSkills": ["string"],',
    '  "relatedConcepts": ["string"],',
    '  "evaluationCriteria": ["string"],',
    '  "explanationAnalyses": [',
    '    {',
    '      "explanationId": "exact ObjectId string from input",',
    '      "title": "string",',
    '      "coreClaims": ["string"],',
    '      "pedagogicalApproach": "string",',
    '      "potentialFrictionPoints": ["string"]',
    '    }',
    '  ]',
    '}',
    'Keep evaluationCriteria common and fair across all explanations.',
  ].join('\n');

  const userPrompt = JSON.stringify({
    concept: experimentSnapshot.concept,
    subject: experimentSnapshot.subject,
    educationLevel: experimentSnapshot.educationLevel,
    description: experimentSnapshot.description ?? '',
    learningObjectives: experimentSnapshot.learningObjectives ?? [],
    prerequisites: experimentSnapshot.prerequisites ?? [],
    explanations: explanationSnapshots.map((exp) => ({
      explanationId: String(exp.explanationId),
      title: exp.title,
      content: exp.content,
      examples: exp.examples ?? [],
      analogies: exp.analogies ?? [],
      teachingMethod: exp.teachingMethod ?? '',
      sequence: exp.sequence ?? 0,
    })),
  });

  return { systemPrompt, userPrompt };
}

function normalizeExplanationAnalyses(rawAnalyses, explanationSnapshots) {
  const byId = new Map(
    rawAnalyses.map((item) => [String(item.explanationId), item])
  );

  return explanationSnapshots.map((snapshot) => {
    const idStr = String(snapshot.explanationId);
    const matched = byId.get(idStr);
    if (!matched) {
      throw aiProviderError();
    }
    return {
      explanationId: new mongoose.Types.ObjectId(idStr),
      title: matched.title,
      coreClaims: matched.coreClaims,
      pedagogicalApproach: matched.pedagogicalApproach ?? '',
      potentialFrictionPoints: matched.potentialFrictionPoints ?? [],
    };
  });
}

export function createConceptAnalysisService({ aiProvider, config, logger }) {
  const maxOutputTokens = config?.ai?.maxOutputTokens ?? 2048;

  return {
    async analyzeRunConceptAndExplanations(run) {
      // Skip provider call on retry if this run already persisted Stage 1 analysis
      if (run.conceptAnalysis && Array.isArray(run.conceptAnalysis.keyIdeas) && run.conceptAnalysis.keyIdeas.length > 0) {
        logger?.info('simulation.stage1_skipped_existing', {
          runId: String(run._id),
          experimentId: String(run.experimentId),
        });
        return run.conceptAnalysis;
      }

      const { provider, model } = aiProvider.getProviderIdentity();
      const cacheKey = buildConceptAnalysisCacheKey({
        experimentSnapshot: run.experimentSnapshot,
        explanationSnapshots: run.explanationSnapshots,
        provider,
        model,
        promptVersion: CONCEPT_ANALYSIS_PROMPT_VERSION,
        temperature: CONCEPT_ANALYSIS_TEMPERATURE,
        maxOutputTokens,
      });

      // Safe exact-match cache reuse across identical snapshot + provider + model + settings
      const cachedRun = await ExperimentRunModel.findOne({
        _id: { $ne: run._id },
        'conceptAnalysis.cacheKey': cacheKey,
      })
        .select('conceptAnalysis')
        .lean();

      if (cachedRun?.conceptAnalysis) {
        const candidate = {
          keyIdeas: cachedRun.conceptAnalysis.keyIdeas,
          requiredInformation: cachedRun.conceptAnalysis.requiredInformation ?? [],
          targetSkills: cachedRun.conceptAnalysis.targetSkills ?? [],
          relatedConcepts: cachedRun.conceptAnalysis.relatedConcepts ?? [],
          evaluationCriteria: cachedRun.conceptAnalysis.evaluationCriteria,
          explanationAnalyses: (cachedRun.conceptAnalysis.explanationAnalyses ?? []).map((item) => ({
            ...item,
            explanationId: String(item.explanationId),
          })),
        };
        const validatedCache = conceptAnalysisOutputSchema.safeParse(candidate);
        if (validatedCache.success) {
          const normalized = normalizeExplanationAnalyses(
            validatedCache.data.explanationAnalyses,
            run.explanationSnapshots
          );
          const reusedAnalysis = {
            cacheKey,
            keyIdeas: validatedCache.data.keyIdeas,
            requiredInformation: validatedCache.data.requiredInformation,
            targetSkills: validatedCache.data.targetSkills,
            relatedConcepts: validatedCache.data.relatedConcepts,
            evaluationCriteria: validatedCache.data.evaluationCriteria,
            explanationAnalyses: normalized,
            generationMetadata: cachedRun.conceptAnalysis.generationMetadata ?? {
              provider,
              model,
              promptVersion: CONCEPT_ANALYSIS_PROMPT_VERSION,
              generationSettings: {
                temperature: CONCEPT_ANALYSIS_TEMPERATURE,
                maxOutputTokens,
              },
              usage: { promptTokens: null, completionTokens: null, totalTokens: null },
            },
            reusedFromCache: true,
            analyzedAt: new Date(),
          };

          await ExperimentRunModel.updateOne(
            { _id: run._id },
            { $set: { conceptAnalysis: reusedAnalysis } }
          );

          logger?.info('simulation.stage1_cache_hit', {
            runId: String(run._id),
            experimentId: String(run.experimentId),
            provider,
            model,
          });

          return reusedAnalysis;
        }
      }

      const { systemPrompt, userPrompt } = buildPrompts(
        run.experimentSnapshot,
        run.explanationSnapshots
      );

      const { data, metadata } = await aiProvider.generateStructured({
        operation: 'concept_analysis',
        language: resolveExperimentLanguage(run.experimentSnapshot),
        languageExemptKeys: ['title'],
        systemPrompt,
        userPrompt,
        schema: conceptAnalysisOutputSchema,
        promptVersion: CONCEPT_ANALYSIS_PROMPT_VERSION,
        temperature: CONCEPT_ANALYSIS_TEMPERATURE,
        maxOutputTokens,
        contextMetadata: {
          runId: String(run._id),
          experimentId: String(run.experimentId),
          stage: 'Initializing',
        },
        mockInput: {
          experimentSnapshot: run.experimentSnapshot,
          explanationSnapshots: run.explanationSnapshots,
        },
      });

      const normalizedAnalyses = normalizeExplanationAnalyses(
        data.explanationAnalyses,
        run.explanationSnapshots
      );

      const persistedAnalysis = {
        cacheKey,
        keyIdeas: data.keyIdeas,
        requiredInformation: data.requiredInformation,
        targetSkills: data.targetSkills,
        relatedConcepts: data.relatedConcepts,
        evaluationCriteria: data.evaluationCriteria,
        explanationAnalyses: normalizedAnalyses,
        generationMetadata: metadata,
        reusedFromCache: false,
        analyzedAt: new Date(),
      };

      await ExperimentRunModel.updateOne(
        { _id: run._id },
        { $set: { conceptAnalysis: persistedAnalysis } }
      );

      return persistedAnalysis;
    },
  };
}
