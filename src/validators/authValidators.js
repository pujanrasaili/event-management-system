const { body, validationResult } = require("express-validator");

// This middleware checks the results collected by the rules below.
// If any rule failed, it stops the request here and sends back the errors.
// If everything passed, it calls next() to let the request continue to the controller.
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  next();
};

// Rules for POST /api/auth/register
// Each line is a small, readable "rule" — express-validator runs them all,
// then handleValidationErrors checks if any failed.
const registerValidationRules = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Name is required")
    .isLength({ min: 2 })
    .withMessage("Name must be at least 2 characters"),

  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Please provide a valid email address")
    .normalizeEmail(), // converts "John@Example.com" -> "john@example.com"

  body("password")
    .notEmpty()
    .withMessage("Password is required")
    .isLength({ min: 6 })
    .withMessage("Password must be at least 6 characters"),

  handleValidationErrors,
];

// Rules for POST /api/auth/login
// Login needs lighter checks — we just need to know something was submitted,
// the actual password check happens against the hashed value in the database.
const loginValidationRules = [
  body("email").trim().notEmpty().withMessage("Email is required").isEmail().withMessage("Please provide a valid email address"),

  body("password").notEmpty().withMessage("Password is required"),

  handleValidationErrors,
];

// Rules for PUT /api/auth/profile
// Notice .optional() on every field — unlike register, nothing here is
// required, since the user might only want to change ONE field. But if a
// field IS sent, it still has to be valid (can't send an empty name, etc).
const updateProfileValidationRules = [
  body("name")
    .optional()
    .trim()
    .isLength({ min: 2 })
    .withMessage("Name must be at least 2 characters"),

  body("email")
    .optional()
    .trim()
    .isEmail()
    .withMessage("Please provide a valid email address")
    .normalizeEmail(),

  body("password")
    .optional()
    .isLength({ min: 6 })
    .withMessage("Password must be at least 6 characters"),

  handleValidationErrors,
];

module.exports = { registerValidationRules, loginValidationRules, updateProfileValidationRules };
