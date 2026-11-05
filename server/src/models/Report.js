import mongoose from 'mongoose';

const reportSchema = new mongoose.Schema(
  {
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reported: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reason: { type: String, required: true, trim: true, minlength: 3, maxlength: 500 },
  },
  { timestamps: true }
);

// One report per reporter/target pair: a single person cannot trigger the auto-ban alone.
reportSchema.index({ reporter: 1, reported: 1 }, { unique: true });

export const Report = mongoose.model('Report', reportSchema);
