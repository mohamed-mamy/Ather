import mongoose from 'mongoose';

export const ASSESSMENT_STATUSES = Object.freeze([
  'Pending',
  'QuestionsReady',
  'Answered',
  'Completed',
  'Failed',
]);

export const ASSESSMENT_QUESTION_TYPES = Object.freeze([
  'concept_understanding',
  'recall_comprehension',
  'application_new_context',
  'concept_distinction',
  'error_detection_correction',
  'reasoning_connection',
]);

export const ASSESSMENT_DIFFICULTY_LEVELS = Object.freeze([
  'foundational',
  'intermediate',
  'transfer',
]);

const stageGenerationMetadataSchema = new mongoose.Schema(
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

const assessmentQuestionSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    type: {
      type: String,
      enum: ASSESSMENT_QUESTION_TYPES,
      required: true,
    },
    objective: { type: String, required: true },
    difficulty: {
      type: String,
      enum: ASSESSMENT_DIFFICULTY_LEVELS,
      required: true,
    },
    prompt: { type: String, required: true },
    expectedFocus: { type: String, default: '' },
  },
  { _id: false }
);

const learnerAnswerSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    responseText: { type: String, required: true },
    groundedKnowledgeUsed: { type: [String], default: [] },
    reflectsMisconception: { type: Boolean, default: false },
    confidenceLevel: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium',
    },
  },
  { _id: false }
);

const perQuestionScoreSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    score: { type: Number, min: 0, max: 100, required: true },
    correctness: {
      type: String,
      enum: ['correct', 'partial', 'incorrect'],
      required: true,
    },
    rationale: { type: String, default: '' },
  },
  { _id: false }
);

const rubricScoresSchema = new mongoose.Schema(
  {
    overall: { type: Number, min: 0, max: 100, required: true },
    answerCorrectness: { type: Number, min: 0, max: 100, required: true },
    conceptualUnderstanding: { type: Number, min: 0, max: 100, required: true },
    applicationCorrectness: { type: Number, min: 0, max: 100, required: true },
    reasoningQuality: { type: Number, min: 0, max: 100, required: true },
    conceptDistinction: { type: Number, min: 0, max: 100, required: true },
    transferScore: { type: Number, min: 0, max: 100, required: true },
    perQuestion: { type: [perQuestionScoreSchema], default: [] },
  },
  { _id: false }
);

const evaluationCriteriaSchema = new mongoose.Schema(
  {
    sharedCriteria: { type: [String], default: [] },
    rubricDimensions: {
      type: [String],
      default: [
        'answerCorrectness',
        'conceptualUnderstanding',
        'applicationCorrectness',
        'reasoningQuality',
        'conceptDistinction',
      ],
    },
    blueprintVersion: { type: String, default: 'stage4-assessment-v1' },
  },
  { _id: false }
);

const assessmentFeedbackSchema = new mongoose.Schema(
  {
    summary: { type: String, default: '' },
    strengths: { type: [String], default: [] },
    weaknesses: { type: [String], default: [] },
    misconceptionNotes: { type: [String], default: [] },
    groundedRationale: { type: String, default: '' },
  },
  { _id: false }
);

const assessmentSchema = new mongoose.Schema(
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
    simulationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Simulation',
      required: true,
    },
    status: {
      type: String,
      enum: ASSESSMENT_STATUSES,
      default: 'Pending',
      required: true,
    },
    questions: {
      type: [assessmentQuestionSchema],
      default: [],
    },
    answers: {
      type: [learnerAnswerSchema],
      default: [],
    },
    scores: {
      type: rubricScoresSchema,
      default: null,
    },
    evaluationCriteria: {
      type: evaluationCriteriaSchema,
      default: () => ({}),
    },
    feedback: {
      type: assessmentFeedbackSchema,
      default: null,
    },
    generationMetadata: {
      questionGeneration: { type: stageGenerationMetadataSchema, default: null },
      answerSimulation: { type: stageGenerationMetadataSchema, default: null },
      grading: { type: stageGenerationMetadataSchema, default: null },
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
    collection: 'Assessments',
  }
);

// Strictly enforce one isolated assessment record per (run, explanation, learner) tuple
assessmentSchema.index(
  { experimentRunId: 1, explanationId: 1, learnerId: 1 },
  { unique: true, name: 'uniq_assessment_per_run_explanation_learner' }
);
assessmentSchema.index({ experimentRunId: 1, status: 1 });

export const AssessmentModel =
  mongoose.models.Assessment || mongoose.model('Assessment', assessmentSchema);
