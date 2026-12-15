export function toRunDto(run) {
  return {
    id: String(run._id ?? run.id),
    experimentId: String(run.experimentId),
    runNumber: run.runNumber,
    status: run.status,
    currentStage: run.currentStage,
    explanationCount: Array.isArray(run.explanationSnapshots) ? run.explanationSnapshots.length : 0,
    learnerCount: Array.isArray(run.learnerSnapshots) ? run.learnerSnapshots.length : 0,
    startedAt: run.startedAt ? new Date(run.startedAt).toISOString() : null,
    completedAt: run.completedAt ? new Date(run.completedAt).toISOString() : null,
    error: run.errorDetails ?? null,
  };
}

export function toRunSummaryDto(run) {
  return {
    ...toRunDto(run),
    explanations: (run.explanationSnapshots ?? []).map((snapshot) => ({
      explanationId: String(snapshot.explanationId),
      title: snapshot.title,
      version: snapshot.version ?? 1,
      sequence: snapshot.sequence ?? 0,
    })),
    learners: (run.learnerSnapshots ?? []).map((snapshot) => ({
      learnerId: String(snapshot.learnerId),
      name: snapshot.name,
    })),
  };
}
