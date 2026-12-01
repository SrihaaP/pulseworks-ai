import { fileTypeFromBuffer } from "file-type";
import multer from "multer";
import { AppError } from "../utils/AppError.js";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

export const taskImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE,
    files: 1,
  },
  fileFilter(_req, file, callback) {
    if (!file.mimetype.startsWith("image/")) {
      return callback(new AppError(400, "INVALID_FILE_TYPE", "Attachment must be an image"));
    }

    return callback(null, true);
  },
});

export async function validateTaskImage(req, _res, next) {
  if (!req.file) return next();

  try {
    const detectedType = await fileTypeFromBuffer(req.file.buffer);

    if (!detectedType?.mime.startsWith("image/")) {
      return next(new AppError(400, "INVALID_FILE_TYPE", "Attachment must be an image"));
    }

    return next();
  } catch (error) {
    return next(error);
  }
}
