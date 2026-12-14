import mongoose from "mongoose";
import multer from "multer";
import { AppError } from "../utils/AppError.js";

export function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);

  let responseError;

  if (error instanceof AppError) {
    responseError = error;
  } else if (error instanceof mongoose.Error.ValidationError) {
    responseError = new AppError(
      400,
      "VALIDATION_ERROR",
      "The submitted data is invalid",
      Object.values(error.errors).map((issue) => ({
        field: issue.path,
        message: issue.message,
      }))
    );
  } else if (error?.code === 11000) {
    responseError = new AppError(
      409,
      "DUPLICATE_RESOURCE",
      "A record with the same unique value already exists"
    );
  } else if (error instanceof mongoose.Error.CastError) {
    responseError = new AppError(400, "INVALID_IDENTIFIER", "The supplied identifier is invalid");
  } else if (error?.type === "entity.parse.failed") {
    responseError = new AppError(400, "INVALID_JSON", "Request body must contain valid JSON");
  } else if (error instanceof multer.MulterError) {
    responseError =
      error.code === "LIMIT_FILE_SIZE"
        ? new AppError(413, "FILE_TOO_LARGE", "Attachment file exceeds the allowed size")
        : new AppError(400, "INVALID_FILE_UPLOAD", "The attachment could not be processed");
  } else if (Number.isInteger(error?.status) && error.status >= 400 && error.status < 500) {
    responseError = new AppError(
      error.status,
      error.status === 413 ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST",
      error.status === 413 ? "Request body exceeds the allowed size" : "Request could not be processed"
    );
  } else {
    console.error("Unhandled API error:", error?.name || "UnknownError");
    responseError = new AppError(500, "INTERNAL_SERVER_ERROR", "An unexpected server error occurred");
  }

  const body = {
    error: {
      code: responseError.code,
      message: responseError.message,
    },
  };

  if (responseError.details) body.error.details = responseError.details;

  return res.status(responseError.statusCode).json(body);
}
