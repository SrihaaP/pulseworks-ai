
import jwt from "jsonwebtoken";
import { User } from "../models/User.js";
import { AppError } from "../utils/AppError.js";
import { env } from "../config/env.js";

export async function authenticate(req, _res, next) {
  const cookieToken = req.cookies?.token;
  const authorization = req.get("authorization");

  // HttpOnly cookie is preferred; Bearer token is retained for API testing.
  const token =
    cookieToken ||
    (authorization?.startsWith("Bearer ")
      ? authorization.slice(7)
      : null);

  if (!token) {
    return next(
      new AppError(
        401,
        "AUTHENTICATION_REQUIRED",
        "A valid authentication token is required"
      )
    );
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET, {
      issuer: "pulseworks-backend",
    });

    if (typeof payload !== "object" || typeof payload.sub !== "string") {
      throw new AppError(401, "INVALID_TOKEN", "The authentication token is invalid");
    }

    const user = await User.findById(payload.sub)
      .select("_id role")
      .lean()
      .exec();

    if (!user) {
      throw new AppError(401, "INVALID_TOKEN", "The authentication token is invalid");
    }

    req.userId = user._id.toString();
    req.userRole = user.role || "Member";

    return next();
  } catch (error) {
    if (error instanceof AppError) return next(error);

    if (
      error instanceof jwt.JsonWebTokenError ||
      error instanceof jwt.TokenExpiredError
    ) {
      return next(
        new AppError(
          401,
          "INVALID_TOKEN",
          "The authentication token is invalid or expired"
        )
      );
    }

    return next(error);
  }
}
