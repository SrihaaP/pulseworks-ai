import mongoose from "mongoose";

const taskSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 80,
    },
    normalizedTitle: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      default: "",
      maxlength: 300,
    },
    priority: {
      type: String,
      enum: ["Low", "Medium", "High"],
      default: "Medium",
    },
    status: {
      type: String,
      enum: ["Pending", "In Progress", "Completed"],
      default: "Pending",
    },
    dueDate: {
      type: String,
      default: "",
    },
    attachmentUrl: {
      type: String,
      default: "",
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
        delete record.normalizedTitle;
        return record;
      },
    },
  }
);

taskSchema.index({ owner: 1, normalizedTitle: 1 }, { unique: true });

export const Task = mongoose.model("Task", taskSchema);
