import mongoose from "mongoose";

const documentChunkSchema = new mongoose.Schema(
  {
    document: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Document",
      required: true,
      index: true,
    },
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
    documentName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    text: {
      type: String,
      required: true,
      trim: true,
    },
    pageNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    pageNumbers: {
      type: [Number],
      required: true,
      default: [],
    },
    embedding: {
      type: [Number],
      required: true,
    },
    embeddingModel: {
      type: String,
      required: true,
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
        delete record.embedding;
        return record;
      },
    },
  }
);

documentChunkSchema.index(
  { document: 1, chunkIndex: 1 },
  { unique: true }
);
documentChunkSchema.index({ owner: 1, task: 1, document: 1 });

export const DocumentChunk = mongoose.model(
  "DocumentChunk",
  documentChunkSchema
);
