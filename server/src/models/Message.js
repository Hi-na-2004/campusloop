import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    conversation: { type: String, required: true }, // sorted "<idA>:<idB>"
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, trim: true, maxlength: 2000, default: '' },
    attachment: {
      storedName: String,
      originalName: String,
      mime: String,
      size: Number,
    },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

messageSchema.index({ conversation: 1, _id: -1 });
messageSchema.index({ recipient: 1, readAt: 1 });
messageSchema.index({ 'attachment.storedName': 1 }, { sparse: true });

export const Message = mongoose.model('Message', messageSchema);
