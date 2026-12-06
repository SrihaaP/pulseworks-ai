
import mongoose from "mongoose";

const teamMemberSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    role: {
      type: String,
      enum: ["Admin", "Member"],
      default: "Member",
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
        return record;
      },
    },
  }
);

teamMemberSchema.index(
  { owner: 1, email: 1 },
  { unique: true }
);

export const TeamMember = mongoose.model("TeamMember", teamMemberSchema);
