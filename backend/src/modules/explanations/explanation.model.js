import mongoose from 'mongoose';

const explanationSchema = new mongoose.Schema(
  {
    experimentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Experiment',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
    },
    examples: {
      type: [String],
      default: [],
    },
    analogies: {
      type: [String],
      default: [],
    },
    teachingMethod: {
      type: String,
      default: '',
      trim: true,
    },
    sequence: {
      type: Number,
      default: 0,
      min: 0,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
    // V2 additive lineage (backward compatible: existing documents read as root revision 1)
    derivedFrom: {
      type: new mongoose.Schema(
        {
          explanationId: { type: mongoose.Schema.Types.ObjectId, required: true },
          version: { type: Number, default: 1 },
          runId: { type: mongoose.Schema.Types.ObjectId, default: null },
        },
        { _id: false }
      ),
      default: null,
    },
    revision: {
      type: Number,
      default: 1,
      min: 1,
    },
    changeSummary: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
    collection: 'Explanations',
  }
);

explanationSchema.index({ experimentId: 1, sequence: 1, createdAt: 1 });
explanationSchema.index({ experimentId: 1, createdAt: 1 });
explanationSchema.index({ 'derivedFrom.explanationId': 1 });

export const ExplanationModel =
  mongoose.models.Explanation || mongoose.model('Explanation', explanationSchema);
