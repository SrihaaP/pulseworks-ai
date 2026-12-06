import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    senderName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 1000,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_document, record) {
        record.id = record._id.toString();
        record.workspaceId = record.workspaceId.toString();
        record.senderId = record.senderId.toString();
        delete record._id;
        delete record.__v;
        return record;
      },
    },
  }
);

messageSchema.index({ workspaceId: 1, createdAt: -1, _id: -1 });

export const Message = mongoose.model("Message", messageSchema);
