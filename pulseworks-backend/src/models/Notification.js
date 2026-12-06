import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: {
      type: String,
      enum: ["task.created", "task.updated", "task.deleted"],
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 600,
    },
    relatedActivityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Activity",
      required: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_document, record) {
        record.id = record._id.toString();
        record.recipient = record.recipient.toString();
        record.workspaceId = record.workspaceId.toString();
        record.actor = record.actor.toString();
        record.relatedActivityId = record.relatedActivityId.toString();
        delete record._id;
        delete record.__v;
        return record;
      },
    },
  }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, isRead: 1 });
notificationSchema.index(
  { recipient: 1, relatedActivityId: 1 },
  { unique: true }
);

export const Notification = mongoose.model(
  "Notification",
  notificationSchema
);
