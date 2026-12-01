import { AppError } from "../utils/AppError.js";

export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        code: issue.code,
        message: issue.message,
      }));

      return next(
        new AppError(400, "VALIDATION_ERROR", "Request body is invalid", details)
      );
    }

    res.locals.validatedBody = result.data;
    return next();
  };
}
