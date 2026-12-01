import jwt from "jsonwebtoken";
import { User } from "../models/User.js";
import { AppError } from "../utils/AppError.js";
import { env } from "../config/env.js";

export async function authenticate(req, _res, next) {
  const authorization = req.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return next(
      new AppError(401, "AUTHENTICATION_REQUIRED", "A valid bearer token is required")
    );
  }

  try {
    const payload = jwt.verify(authorization.slice(7), env.JWT_SECRET, {
      issuer: "pulseworks-backend",
    });

    if (typeof payload !== "object" || typeof payload.sub !== "string") {
      throw new AppError(401, "INVALID_TOKEN", "The authentication token is invalid");
    }

    const user = await User.findById(payload.sub).select("_id").lean().exec();

    if (!user) {
      throw new AppError(401, "INVALID_TOKEN", "The authentication token is invalid");
    }

    req.userId = user._id.toString();
    return next();
  } catch (error) {
    if (error instanceof AppError) return next(error);

    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      return next(
        new AppError(401, "INVALID_TOKEN", "The authentication token is invalid or expired")
      );
    }

    return next(error);
  }
}
