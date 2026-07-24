// A regular Error only has a .message. This adds a .statusCode too,
// so when we throw new AppError("Event not found", 404), our error
// handler knows to respond with 404 instead of always defaulting to 500.
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
  }
}

module.exports = AppError;
