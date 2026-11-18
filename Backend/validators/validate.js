import { validationResult } from 'express-validator';

function validate(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  const errors = result.array({ onlyFirstError: true }).map((error) => ({
    field: error.path,
    message: error.msg,
  }));
  res.status(422).json({ message: 'Validation failed', errors });
}

export { validate };
