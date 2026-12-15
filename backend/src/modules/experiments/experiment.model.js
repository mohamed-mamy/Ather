import mongoose from 'mongoose';
import { SUPPORTED_LANGUAGES } from '../../shared/language/language.js';

export const EXPERIMENT_STATUSES = Object.freeze([
  'Draft',
  'Ready',
  'Initializing',
  'Simulating',
  'Assessing',
  'Analyzing',
  'Completed',
  'Failed',
]);

export const ACTIVE_RUN_STATUSES = Object.freeze([
  'Initializing',
  'Simulating',
  'Assessing',
  'Analyzing',
]);

export const PRE_RUN_STATUSES = Object.freeze(['Draft', 'Ready']);

const experimentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    educationLevel: {
      type: String,
      required: true,
      trim: true,
    },
    concept: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    learningObjectives: {
      type: [String],
      default: [],
    },
    prerequisites: {
      type: [String],
      default: [],
    },
    selectedLearners: {
      type: [mongoose.Schema.Types.ObjectId],
      default: [],
    },
    status: {
      type: String,
      enum: EXPERIMENT_STATUSES,
      default: 'Draft',
      required: true,
    },
    explanationCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    // V2: language of all AI-generated content for this experiment ('ar' | 'en').
    // Absent on experiments created before V2; resolved from their content on read.
    language: {
      type: String,
      enum: SUPPORTED_LANGUAGES,
      default: undefined,
    },
    lastRunAt: {
      type: Date,
      default: null,
    },
    latestRunId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ExperimentRun',
      default: null,
    },
    latestCompletedRunId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ExperimentRun',
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'Experiments',
  }
);

experimentSchema.index({ userId: 1, updatedAt: -1 });
experimentSchema.index({ userId: 1, createdAt: -1 });
experimentSchema.index({ userId: 1, status: 1 });
experimentSchema.index({ userId: 1, subject: 1, educationLevel: 1 });

export const ExperimentModel =
  mongoose.models.Experiment || mongoose.model('Experiment', experimentSchema);
