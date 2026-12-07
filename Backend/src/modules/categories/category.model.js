import mongoose from "mongoose";

const categorySchema = new mongoose.Schema(
  {
    // null = system default, shared by everyone
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    name: { type: String, required: true, trim: true, maxlength: 50 },
    type: { type: String, enum: ["income", "expense"], required: true },
    color: { type: String, default: "#64748b", match: /^#[0-9a-fA-F]{6}$/ },
  },
  { timestamps: true },
);

// "Food" and "food" count as the same name
categorySchema.index(
  { user: 1, name: 1, type: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);

export const Category = mongoose.model("Category", categorySchema);