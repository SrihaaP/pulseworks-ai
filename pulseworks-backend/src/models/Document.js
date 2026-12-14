import mongoose from "mongoose";

const documentSchema = new mongoose.Schema(
  {
    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      required: true,
      index: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    mimeType: {
      type: String,
      required: true,
      enum: ["application/pdf"],
    },
    size: {
      type: Number,
      required: true,
      min: 1,
    },
    fileData: {
      type: Buffer,
      required: true,
    },
    pageCount: {
      type: Number,
      required: true,
      min: 1,
    },
    chunkCount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    embeddingModel: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ["processing", "ready", "failed"],
      default: "processing",
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_document, record) {
        record.id = record._id.toString();
        delete record._id;
        delete record.__v;
        delete record.owner;
        delete record.fileData;
        return record;
      },
    },
  }
);

documentSchema.index({ owner: 1, task: 1, createdAt: -1 });

export const Document = mongoose.model("Document", documentSchema);
