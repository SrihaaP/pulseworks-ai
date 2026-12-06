import mongoose from "mongoose";

const activitySchema = new mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    activityType: {
      type: String,
      enum: ["task.created", "task.updated", "task.deleted"],
      required: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    relatedTaskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_document, record) {
        record.id = record._id.toString();
        const actor = record.actor;

        if (actor && typeof actor === "object" && actor._id) {
          record.actorName = actor.displayName || "Workspace member";
          record.actor = actor._id.toString();
        } else {
          record.actor = actor?.toString() ?? null;
        }

        record.workspaceId = record.workspaceId.toString();
        record.relatedTaskId = record.relatedTaskId.toString();
        delete record._id;
        delete record.__v;
        return record;
      },
    },
  }
);

activitySchema.index({ workspaceId: 1, createdAt: -1 });

export const Activity = mongoose.model("Activity", activitySchema);
