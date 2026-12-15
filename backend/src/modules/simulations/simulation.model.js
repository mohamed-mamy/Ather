import mongoose from 'mongoose';

export const SIMULATION_STATUSES = Object.freeze([
  'Pending',
  'Running',
  'Completed',
  'Failed',
]);

const generationMetadataSchema = new mongoose.Schema(
  {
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
  { _id: false }
);

const initialStateSchema = new mongoose.Schema(
  {
    learnerId: { type: mongoose.Schema.Types.ObjectId, required: true },
    learnerName: { type: String, required: true },
    cognitiveProfile: { type: String, default: '' },
    initialKnowledge: { type: String, default: '' },
    strengths: { type: [String], default: [] },
    weaknesses: { type: [String], default: [] },
    commonMisconceptions: { type: [String], default: [] },
    learningBehavior: { type: String, default: '' },
    responsePatterns: { type: String, default: '' },
    baselineReset: { type: Boolean, default: true },
    priorExplanationExposure: { type: Boolean, default: false },
    initializedAt: { type: Date, required: true },
  },
  { _id: false }
);

const learningStepSchema = new mongoose.Schema(
  {
    stage: { type: String, required: true },
    observation: { type: String, required: true },
  },
  { _id: false }
);

const misconceptionSchema = new mongoose.Schema(
  {
    concept: { type: String, required: true },
    description: { type: String, required: true },
    triggerInExplanation: { type: String, default: '' },
  },
  { _id: false }
);

const keyIdeaUnderstandingSchema = new mongoose.Schema(
  {
    idea: { type: String, required: true },
    level: {
      type: String,
      enum: ['strong', 'partial', 'weak', 'none'],
      required: true,
    },
    evidence: { type: String, default: '' },
  },
  { _id: false }
);

const simulationOutputSchema = new mongoose.Schema(
  {
    errorsMade: { type: [String], default: [] },
    keyIdeaUnderstanding: { type: [keyIdeaUnderstandingSchema], default: [] },
    ideaConnections: { type: String, default: '' },
    theoryToApplicationTransition: { type: String, default: '' },
    groundedRationale: { type: String, default: '' },
  },
  { _id: false }
);

const simulationSchema = new mongoose.Schema(
  {
    experimentRunId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ExperimentRun',
      required: true,
    },
    explanationId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    learnerId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    status: {
      type: String,
      enum: SIMULATION_STATUSES,
      default: 'Pending',
      required: true,
    },
    initialState: {
      type: initialStateSchema,
      required: true,
    },
    learningProcess: {
      type: [learningStepSchema],
      default: [],
    },
    understoodConcepts: {
      type: [String],
      default: [],
    },
    misunderstoodConcepts: {
      type: [String],
      default: [],
    },
    misconceptions: {
      type: [misconceptionSchema],
      default: [],
    },
    simulationOutput: {
      type: simulationOutputSchema,
      default: null,
    },
    generationMetadata: {
      type: generationMetadataSchema,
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
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'Simulations',
  }
);

// Strictly enforce one isolated simulation record per (run, explanation, learner) tuple
simulationSchema.index(
  { experimentRunId: 1, explanationId: 1, learnerId: 1 },
  { unique: true, name: 'uniq_simulation_per_run_explanation_learner' }
);
simulationSchema.index({ experimentRunId: 1, status: 1 });

export const SimulationModel =
  mongoose.models.Simulation || mongoose.model('Simulation', simulationSchema);
