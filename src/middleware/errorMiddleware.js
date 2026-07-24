// Runs when no route matched the request at all (e.g. GET /api/blahblah).
// We turn it into an error and pass it along to errorHandler below.
const notFound = (req, res, next) => {
  const error = new Error(`Route not found - ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
};

// The ONE place that formats every error response in the whole app.
// Express recognizes this as an error handler because it takes 4 arguments
// (err, req, res, next) instead of the usual 3.
const errorHandler = (err, req, res, next) => {
  // If a controller/middleware set a specific statusCode (like our AppError),
  // use that. Otherwise default to 500 (generic server error).
  let statusCode = err.statusCode || 500;
  let message = err.message || "Server error";

  // Mongoose gives a specific error name when an :id in the URL isn't a
  // valid MongoDB ObjectId (e.g. /api/events/abc123). Catch that here and
  // turn it into a clean 404 instead of a scary 500.
  if (err.name === "CastError") {
    statusCode = 404;
    message = "Resource not found";
  }

  // Mongoose validation errors (e.g. from schema `required` fields).
  if (err.name === "ValidationError") {
    statusCode = 400;
    message = Object.values(err.errors).map((val) => val.message).join(", ");
  }

  // Duplicate key error (e.g. registering with an email that already exists,
  // if you rely on the unique index instead of your manual findOne check).
  if (err.code === 11000) {
    statusCode = 400;
    message = "Duplicate field value entered";
  }

  res.status(statusCode).json({
    message,
    // Only include the stack trace during development — never show it to
    // real users in production, it can leak details about your server.
    stack: process.env.NODE_ENV === "production" ? undefined : err.stack,
  });
};

module.exports = { notFound, errorHandler };
