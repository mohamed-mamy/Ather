import mongoose from 'mongoose';

export const RUN_STATUSES = Object.freeze([
  'Ready',
  'Initializing',
  'Simulating',
  'Assessing',
  'Analyzing',
  'Completed',
  'Failed',
]);

export const ACTIVE_RUN_RECORD_STATUSES = Object.freeze([
  'Ready',
  'Initializing',
  'Simulating',
  'Assessing',
  'Analyzing',
]);

const experimentSnapshotSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    subject: { type: String, required: true },
    educationLevel: { type: String, required: true },
    concept: { type: String, required: true },
    description: { type: String, default: '' },
    learningObjectives: { type: [String], default: [] },
    prerequisites: { type: [String], default: [] },
    // V2: 'ar' | 'en'. Absent on runs created before V2 (resolved from content on read).
    language: { type: String, default: undefined },
  },
  { _id: false }
);

const explanationSnapshotSchema = new mongoose.Schema(
  {
    explanationId: { type: mongoose.Schema.Types.ObjectId, required: true },
    title: { type: String, required: true },
    content: { type: String, required: true },
    examples: { type: [String], default: [] },
    analogies: { type: [String], default: [] },
    teachingMethod: { type: String, default: '' },
    sequence: { type: Number, default: 0 },
    version: { type: Number, default: 1 },
  },
  { _id: false }
);

const learnerSnapshotSchema = new mongoose.Schema(
  {
    learnerId: { type: mongoose.Schema.Types.ObjectId, required: true },
    name: { type: String, required: true },
    avatar: { type: String, default: '' },
    description: { type: String, default: '' },
    cognitiveProfile: { type: String, default: '' },
    initialKnowledge: { type: String, default: '' },
    strengths: { type: [String], default: [] },
    weaknesses: { type: [String], default: [] },
    commonMisconceptions: { type: [String], default: [] },
    learningBehavior: { type: String, default: '' },
    responsePatterns: { type: String, default: '' },
  },
  { _id: false }
);

const conceptAnalysisSchema = new mongoose.Schema(
  {
    cacheKey: { type: String, required: true },
    keyIdeas: { type: [String], default: [] },
    requiredInformation: { type: [String], default: [] },
    targetSkills: { type: [String], default: [] },
    relatedConcepts: { type: [String], default: [] },
    evaluationCriteria: { type: [String], default: [] },
    explanationAnalyses: {
      type: [
        new mongoose.Schema(
          {
            explanationId: { type: mongoose.Schema.Types.ObjectId, required: true },
            title: { type: String, required: true },
            coreClaims: { type: [String], default: [] },
            pedagogicalApproach: { type: String, default: '' },
            potentialFrictionPoints: { type: [String], default: [] },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    generationMetadata: {
      provider: { type: String, default: '' },
      model: { type: String, default: '' },
      promptVersion: { type: String, default: '' },
      language: { type: String, default: null }, // V2: experiment language the content was generated in
      generationSettings: { type: mongoose.Schema.Types.Mixed, default: {} },
      usage: {
        promptTokens: { type: Number, default: null },
        completionTokens: { type: Number, default: null },
        totalTokens: { type: Number, default: null },
      },
    },
    reusedFromCache: { type: Boolean, default: false },
    analyzedAt: { type: Date, required: true },
  },
  { _id: false }
);

const assessmentBlueprintQuestionSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    type: { type: String, required: true },
    objective: { type: String, required: true },
    difficulty: { type: String, required: true },
    prompt: { type: String, required: true },
    expectedFocus: { type: String, default: '' },
  },
  { _id: false }
);

const assessmentBlueprintSetSchema = new mongoose.Schema(
  {
    explanationId: { type: mongoose.Schema.Types.ObjectId, required: true },
    questions: { type: [assessmentBlueprintQuestionSchema], default: [] },
  },
  { _id: false }
);

const assessmentBlueprintsSchema = new mongoose.Schema(
  {
    sharedObjectives: { type: [String], default: [] },
    evaluationCriteria: { type: [String], default: [] },
    difficultyDistribution: {
      foundational: { type: Number, default: 0 },
      intermediate: { type: Number, default: 0 },
      transfer: { type: Number, default: 0 },
    },
    setsByExplanation: { type: [assessmentBlueprintSetSchema], default: [] },
    generationMetadata: {
      provider: { type: String, default: '' },
      model: { type: String, default: '' },
      promptVersion: { type: String, default: '' },
      language: { type: String, default: null }, // V2: experiment language the content was generated in
      generationSettings: { type: mongoose.Schema.Types.Mixed, default: {} },
      usage: {
        promptTokens: { type: Number, default: null },
        completionTokens: { type: Number, default: null },
        totalTokens: { type: Number, default: null },
      },
    },
    generatedAt: { type: Date, required: true },
  },
  { _id: false }
);

const stageCheckpointsSchema = new mongoose.Schema(
  {
    initializingCompletedAt: { type: Date, default: null },
    simulatingCompletedAt: { type: Date, default: null },
    assessmentBlueprintsCompletedAt: { type: Date, default: null },
    assessingCompletedAt: { type: Date, default: null },
    analyzingCompletedAt: { type: Date, default: null },
    failedStage: { type: String, default: null },
    attemptCount: { type: Number, default: 0, min: 0 },
    lastAttemptAt: { type: Date, default: null },
  },
  { _id: false }
);

const workerLeaseSchema = new mongoose.Schema(
  {
    workerId: { type: String, default: null },
    lockedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
  },
  { _id: false }
);

const experimentRunSchema = new mongoose.Schema(
  {
    experimentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Experiment',
      required: true,
    },
    runNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    experimentSnapshot: {
      type: experimentSnapshotSchema,
      required: true,
    },
    explanationSnapshots: {
      type: [explanationSnapshotSchema],
      required: true,
    },
    learnerSnapshots: {
      type: [learnerSnapshotSchema],
      required: true,
    },
    status: {
      type: String,
      enum: RUN_STATUSES,
      default: 'Ready',
      required: true,
    },
    currentStage: {
      type: String,
      enum: RUN_STATUSES,
      default: 'Ready',
      required: true,
    },
    startedAt: {
      type: Date,
      required: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    errorCode: {
      type: String,
      default: null,
    },
    errorDetails: {
      type: String,
      default: null,
    },
    conceptAnalysis: {
      type: conceptAnalysisSchema,
      default: null,
    },
    assessmentBlueprints: {
      type: assessmentBlueprintsSchema,
      default: null,
    },
    stageCheckpoints: {
      type: stageCheckpointsSchema,
      default: () => ({}),
    },
    workerLease: {
      type: workerLeaseSchema,
      default: () => ({}),
    },
  },
  {
    timestamps: true,
    collection: 'ExperimentRuns',
  }
);

experimentRunSchema.index({ experimentId: 1, runNumber: -1 }, { unique: true });
experimentRunSchema.index({ experimentId: 1, status: 1 });
experimentRunSchema.index({ status: 1, 'workerLease.expiresAt': 1 });
experimentRunSchema.index({ 'conceptAnalysis.cacheKey': 1 });
experimentRunSchema.index(
  { experimentId: 1 },
  {
    unique: true,
    name: 'uniq_active_run_per_experiment',
    partialFilterExpression: {
      status: { $in: ['Ready', 'Initializing', 'Simulating', 'Assessing', 'Analyzing'] },
    },
  }
);

export const ExperimentRunModel =
  mongoose.models.ExperimentRun || mongoose.model('ExperimentRun', experimentRunSchema);
