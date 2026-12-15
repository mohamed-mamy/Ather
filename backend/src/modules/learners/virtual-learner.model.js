import mongoose from 'mongoose';

const virtualLearnerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    avatar: {
      type: String,
      default: '',
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    cognitiveProfile: {
      type: String,
      default: '',
      trim: true,
    },
    initialKnowledge: {
      type: String,
      default: '',
      trim: true,
    },
    strengths: {
      type: [String],
      default: [],
    },
    weaknesses: {
      type: [String],
      default: [],
    },
    commonMisconceptions: {
      type: [String],
      default: [],
    },
    learningBehavior: {
      type: String,
      default: '',
      trim: true,
    },
    responsePatterns: {
      type: String,
      default: '',
      trim: true,
    },
    // V2: localized profile text. The base fields are English; translations.ar holds the
    // Arabic version of the same profile (same learner, same traits).
    translations: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    collection: 'VirtualLearners',
  }
);

virtualLearnerSchema.index({ isActive: 1, name: 1 });

export const VirtualLearnerModel =
  mongoose.models.VirtualLearner || mongoose.model('VirtualLearner', virtualLearnerSchema);
