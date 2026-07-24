// This wraps an async controller function.
// If the function throws an error (or a promise rejects), this automatically
// catches it and calls next(error) for us — so we never have to write
// try/catch inside individual controllers again.
//
// Example usage:
//   const getEvents = asyncHandler(async (req, res) => {
//     const events = await Event.find();
//     res.json(events);
//   });
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = asyncHandler;
