import { fileTypeFromBuffer } from "file-type";
import multer from "multer";
import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

const PDF_MAX_SIZE = env.PDF_MAX_SIZE_MB * 1024 * 1024;

export const taskDocumentUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: PDF_MAX_SIZE,
    files: 1,
  },
  fileFilter(_req, file, callback) {
    if (file.mimetype !== "application/pdf") {
      return callback(
        new AppError(
          400,
          "INVALID_FILE_TYPE",
          "Document attachment must be a PDF"
        )
      );
    }

    return callback(null, true);
  },
});

export async function validateTaskDocument(req, _res, next) {
  if (!req.file) return next();

  try {
    const detectedType = await fileTypeFromBuffer(req.file.buffer);
    const hasPdfSignature =
      req.file.buffer.length >= 5 &&
      req.file.buffer.subarray(0, 5).toString("ascii") === "%PDF-";

    if (
      !hasPdfSignature ||
      detectedType?.mime !== "application/pdf"
    ) {
      return next(
        new AppError(
          400,
          "INVALID_PDF",
          "The uploaded file is not a valid PDF"
        )
      );
    }

    return next();
  } catch (error) {
    return next(error);
  }
}
