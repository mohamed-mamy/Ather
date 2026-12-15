import mongoose from 'mongoose';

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

const overallResultsSchema = new mongoose.Schema(
  {
    explanationsTested: { type: Number, required: true, min: 0 },
    learnersParticipated: { type: Number, required: true, min: 0 },
    bestExplanationId: { type: mongoose.Schema.Types.ObjectId, default: null },
    bestExplanationTitle: { type: String, default: '' },
    bestExplanationOverallScore: { type: Number, default: 0 },
    averageUnderstandingScore: { type: Number, default: 0 },
    averageApplicationScore: { type: Number, default: 0 },
    averageConceptDistinctionScore: { type: Number, default: 0 },
    averageTransferScore: { type: Number, default: 0 },
    averageOverallScore: { type: Number, default: 0 },
    keyFindings: { type: [String], default: [] },
  },
  { _id: false }
);

const explanationComparisonItemSchema = new mongoose.Schema(
  {
    explanationId: { type: mongoose.Schema.Types.ObjectId, required: true },
    title: { type: String, required: true },
    sequence: { type: Number, default: 0 },
    version: { type: Number, default: 1 },
    understandingScore: { type: Number, min: 0, max: 100, required: true },
    applicationScore: { type: Number, min: 0, max: 100, required: true },
    conceptDistinctionScore: { type: Number, min: 0, max: 100, required: true },
    transferScore: { type: Number, min: 0, max: 100, required: true },
    reasoningQualityScore: { type: Number, min: 0, max: 100, required: true },
    answerCorrectnessScore: { type: Number, min: 0, max: 100, required: true },
    overallPerformance: { type: Number, min: 0, max: 100, required: true },
  },
  { _id: false }
);

const explanationAnalysisItemSchema = new mongoose.Schema(
  {
    explanationId: { type: mongoose.Schema.Types.ObjectId, required: true },
    title: { type: String, required: true },
    strengths: { type: [String], default: [] },
    weaknesses: { type: [String], default: [] },
    supportingElements: { type: [String], default: [] },
    difficultyElements: { type: [String], default: [] },
    resultingMisconceptions: { type: [String], default: [] },
    benefitedLearnerProfiles: { type: [String], default: [] },
    strugglingLearnerProfiles: { type: [String], default: [] },
  },
  { _id: false }
);

const learnerExplanationOutcomeSchema = new mongoose.Schema(
  {
    explanationId: { type: mongoose.Schema.Types.ObjectId, required: true },
    explanationTitle: { type: String, required: true },
    understandingLevel: { type: Number, min: 0, max: 100, required: true },
    applicationLevel: { type: Number, min: 0, max: 100, required: true },
    conceptDistinctionLevel: { type: Number, min: 0, max: 100, required: true },
    transferLevel: { type: Number, min: 0, max: 100, required: true },
    overallScore: { type: Number, min: 0, max: 100, required: true },
    understoodConcepts: { type: [String], default: [] },
    misunderstoodConcepts: { type: [String], default: [] },
    errorsMade: { type: [String], default: [] },
    misconceptions: { type: [String], default: [] },
  },
  { _id: false }
);

const learnerComparisonItemSchema = new mongoose.Schema(
  {
    learnerId: { type: mongoose.Schema.Types.ObjectId, required: true },
    learnerName: { type: String, required: true },
    cognitiveProfile: { type: String, default: '' },
    bestExplanationId: { type: mongoose.Schema.Types.ObjectId, default: null },
    bestExplanationTitle: { type: String, default: '' },
    bestOverallScore: { type: Number, default: 0 },
    outcomesByExplanation: { type: [learnerExplanationOutcomeSchema], default: [] },
    understoodConcepts: { type: [String], default: [] },
    misunderstoodConcepts: { type: [String], default: [] },
    errorsMade: { type: [String], default: [] },
    differenceExplanation: { type: String, default: '' },
  },
  { _id: false }
);

const recommendationItemSchema = new mongoose.Schema(
  {
    explanationId: { type: mongoose.Schema.Types.ObjectId, default: null },
    explanationTitle: { type: String, default: '' },
    title: { type: String, required: true },
    action: { type: String, required: true },
    rationale: { type: String, required: true },
    targetLearnerProfiles: { type: [String], default: [] },
    priority: {
      type: String,
      enum: ['high', 'medium', 'low'],
      default: 'medium',
    },
  },
  { _id: false }
);

const reportSchema = new mongoose.Schema(
  {
    experimentRunId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ExperimentRun',
      required: true,
    },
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
    experimentTitle: {
      type: String,
      required: true,
    },
    concept: {
      type: String,
      required: true,
    },
    subject: {
      type: String,
      required: true,
    },
    educationLevel: {
      type: String,
      required: true,
    },
    overallResults: {
      type: overallResultsSchema,
      required: true,
    },
    explanationComparisons: {
      type: [explanationComparisonItemSchema],
      default: [],
    },
    explanationAnalyses: {
      type: [explanationAnalysisItemSchema],
      default: [],
    },
    learnerComparisons: {
      type: [learnerComparisonItemSchema],
      default: [],
    },
    strengths: {
      type: [String],
      default: [],
    },
    weaknesses: {
      type: [String],
      default: [],
    },
    insights: {
      type: [String],
      default: [],
    },
    recommendations: {
      type: [recommendationItemSchema],
      default: [],
    },
    scientificCaveat: {
      type: String,
      required: true,
    },
    generationMetadata: {
      type: generationMetadataSchema,
      default: null,
    },
    generatedAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
    collection: 'Reports',
  }
);

reportSchema.index({ experimentRunId: 1 }, { unique: true, name: 'uniq_report_per_run' });
reportSchema.index({ experimentId: 1, generatedAt: -1 });

export const ReportModel =
  mongoose.models.Report || mongoose.model('Report', reportSchema);
