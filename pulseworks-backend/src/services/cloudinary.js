import { v2 as cloudinary } from "cloudinary";
import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

export function uploadTaskImage(buffer) {
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new AppError(503, "IMAGE_UPLOAD_NOT_CONFIGURED", "Image uploads are not configured");
  }

  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      { folder: "pulseworks/tasks", resource_type: "image" },
      (error, result) => {
        if (error) {
          return reject(
            new AppError(502, "IMAGE_UPLOAD_FAILED", "Image upload to Cloudinary failed")
          );
        }

        if (!result?.secure_url || !result.secure_url.startsWith("https://")) {
          return reject(
            new AppError(502, "INVALID_IMAGE_URL", "Cloudinary did not return a secure image URL")
          );
        }

        return resolve(result.secure_url);
      }
    );

    uploadStream.end(buffer);
  });
}
