import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { User } from "../models/User.js";
import { validateBody } from "../middleware/validate.js";
import { registerSchema, loginSchema } from "../schemas/authSchemas.js";
import { AppError } from "../utils/AppError.js";
import { env } from "../config/env.js";

const router = Router();

function createToken(userId) {
  return jwt.sign({}, env.JWT_SECRET, {
    subject: userId.toString(),
    expiresIn: env.JWT_EXPIRES_IN,
    issuer: "pulseworks-backend",
  });
}

function serializeUser(user) {
  return {
    id: user._id.toString(),
    email: user.email,
    displayName: user.displayName,
  };
}

router.post("/register", validateBody(registerSchema), async (_req, res, next) => {
  try {
    const { email, password, displayName } = res.locals.validatedBody;
    const existingUser = await User.findOne({ email }).select("_id").lean().exec();

    if (existingUser) {
      throw new AppError(409, "EMAIL_IN_USE", "An account with this email already exists");
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ email, displayName, passwordHash });

    return res.status(201).json({
      data: {
        user: serializeUser(user),
        token: createToken(user._id),
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/login", validateBody(loginSchema), async (_req, res, next) => {
  try {
    const { email, password } = res.locals.validatedBody;
    const user = await User.findOne({ email }).select("+passwordHash").exec();
    const passwordMatches = user
      ? await bcrypt.compare(password, user.passwordHash)
      : false;

    if (!passwordMatches) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
    }

    return res.json({
      data: {
        user: serializeUser(user),
        token: createToken(user._id),
      },
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
