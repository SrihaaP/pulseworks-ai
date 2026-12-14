
import "dotenv/config";
import { z } from "zod";

const corsOriginSchema = z
  .url()
  .refine((value) => {
    const origin = new URL(value);
    return (
      ["http:", "https:"].includes(origin.protocol) &&
      origin.pathname === "/" &&
      !origin.search &&
      !origin.hash
    );
  }, "CORS origins must be exact HTTP or HTTPS origins");

const optionalCloudinaryValue = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().trim().min(1).optional()
);

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),

  MONGODB_URI: z
    .string()
    .min(1)
    .refine(
      (value) => value.startsWith("mongodb://") || value.startsWith("mongodb+srv://"),
      "MONGODB_URI must be a MongoDB connection string"
    ),

  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_EXPIRES_IN: z.string().min(1).default("1d"),

  CLOUDINARY_CLOUD_NAME: optionalCloudinaryValue,
  CLOUDINARY_API_KEY: optionalCloudinaryValue,
  CLOUDINARY_API_SECRET: optionalCloudinaryValue,

  OPENROUTER_API_KEY: optionalCloudinaryValue,
  OPENROUTER_MODEL: z.string().trim().min(1).default("openrouter/free"),
  OPENROUTER_EMBEDDING_MODEL: z
    .string()
    .trim()
    .min(1)
    .default("openai/text-embedding-3-small"),

  PDF_MAX_SIZE_MB: z.coerce.number().int().min(1).max(50).default(10),
  PDF_CHUNK_SIZE: z.coerce.number().int().min(300).max(8000).default(1200),
  PDF_CHUNK_OVERLAP: z.coerce.number().int().min(0).max(1000).default(150),
  EMBEDDING_DIMENSIONS: z.coerce.number().int().min(64).max(4096).default(1536),
  ATLAS_VECTOR_INDEX: optionalCloudinaryValue,
  VECTOR_NUM_CANDIDATES: z.coerce.number().int().min(10).max(1000).default(100),
  VECTOR_SCORE_THRESHOLD: z.coerce.number().min(0).max(1).default(0.65),

  CORS_ORIGINS: z
    .string()
    .default("http://localhost:5173")
    .transform((value) => value.split(",").map((origin) => origin.trim()).filter(Boolean))
    .pipe(z.array(corsOriginSchema).min(1))
    .transform((origins) => origins.map((origin) => new URL(origin).origin)),
}).refine(
  (value) => {
    const cloudinaryValues = [
      value.CLOUDINARY_CLOUD_NAME,
      value.CLOUDINARY_API_KEY,
      value.CLOUDINARY_API_SECRET,
    ];

    return cloudinaryValues.every(Boolean) || cloudinaryValues.every((item) => !item);
  },
  {
    message:
      "CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET must be configured together",
    path: ["CLOUDINARY_CLOUD_NAME"],
  }
);

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const issues = result.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");

  throw new Error(`Invalid backend environment: ${issues}`);
}

export const env = Object.freeze(result.data);
