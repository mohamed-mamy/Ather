import { resolveExperimentLanguage } from '../../shared/language/language.js';

export function toExperimentDto(experiment) {
  return {
    id: String(experiment._id ?? experiment.id),
    title: experiment.title,
    subject: experiment.subject,
    educationLevel: experiment.educationLevel,
    concept: experiment.concept,
    description: experiment.description ?? '',
    learningObjectives: Array.isArray(experiment.learningObjectives)
      ? experiment.learningObjectives
      : [],
    prerequisites: Array.isArray(experiment.prerequisites) ? experiment.prerequisites : [],
    selectedLearners: Array.isArray(experiment.selectedLearners)
      ? experiment.selectedLearners.map((id) => String(id))
      : [],
    language: resolveExperimentLanguage(experiment),
    status: experiment.status,
    explanationCount: typeof experiment.explanationCount === 'number' ? experiment.explanationCount : 0,
    createdAt: new Date(experiment.createdAt).toISOString(),
    updatedAt: new Date(experiment.updatedAt).toISOString(),
    lastRunAt: experiment.lastRunAt ? new Date(experiment.lastRunAt).toISOString() : null,
    latestRunId: experiment.latestRunId ? String(experiment.latestRunId) : null,
    latestCompletedRunId: experiment.latestCompletedRunId
      ? String(experiment.latestCompletedRunId)
      : null,
  };
}
