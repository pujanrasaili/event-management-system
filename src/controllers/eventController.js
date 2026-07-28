const Event = require("../models/Event");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");

// @desc    Create a new event
// @route   POST /api/events
// @access  Private (requires login)
const createEvent = asyncHandler(async (req, res) => {
  const { title, description, location, date } = req.body;

  if (!title || !description || !location || !date) {
    throw new AppError("Please provide title, description, location and date", 400);
  }

  const event = await Event.create({
    title,
    description,
    location,
    date,
    organizer: req.user._id,
  });

  res.status(201).json(event);
});

// @desc    Get all events (supports filtering & pagination via query string)
// @route   GET /api/events?location=Kathmandu&title=meetup&page=1&limit=10
// @access  Public
const getEvents = asyncHandler(async (req, res) => {
  // --- FILTERING ---
  // Start with an empty filter object, then add conditions only for
  // query params that were actually provided in the URL.
  const filter = {};

  if (req.query.location) {
    // "i" = case-insensitive, so "kathmandu" also matches "Kathmandu".
    // We use a regex instead of exact match so partial text also works,
    // e.g. ?location=kath matches "Kathmandu".
    filter.location = { $regex: req.query.location, $options: "i" };
  }

  if (req.query.title) {
    filter.title = { $regex: req.query.title, $options: "i" };
  }

  // Optional date range: ?dateFrom=2026-08-01&dateTo=2026-08-31
  if (req.query.dateFrom || req.query.dateTo) {
    filter.date = {};
    if (req.query.dateFrom) filter.date.$gte = new Date(req.query.dateFrom);
    if (req.query.dateTo) filter.date.$lte = new Date(req.query.dateTo);
  }

  // --- PAGINATION ---
  // Convert query strings to numbers, with sensible defaults.
  // Number("abc") would give NaN, so we fall back to defaults using || .
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  // Run the actual filtered + paginated query...
  const events = await Event.find(filter)
    .populate("organizer", "name email")
    .sort({ date: 1 })
    .skip(skip)
    .limit(limit);

  // ...and separately count how many TOTAL results match the filter
  // (ignoring pagination), so the frontend knows how many pages exist.
  const totalEvents = await Event.countDocuments(filter);

  res.json({
    events,
    page,
    totalPages: Math.ceil(totalEvents / limit),
    totalEvents,
  });
});

// @desc    Get single event by id
// @route   GET /api/events/:id
// @access  Public
const getEventById = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id).populate("organizer", "name email");

  if (!event) {
    throw new AppError("Event not found", 404);
  }

  res.json(event);
});

// @desc    Update an event
// @route   PUT /api/events/:id
// @access  Private (only the organizer who created it)
const updateEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);

  if (!event) {
    throw new AppError("Event not found", 404);
  }

  if (event.organizer.toString() !== req.user._id.toString()) {
    throw new AppError("Not authorized to update this event", 403);
  }

  const { title, description, location, date } = req.body;

  if (title) event.title = title;
  if (description) event.description = description;
  if (location) event.location = location;
  if (date) event.date = date;

  const updatedEvent = await event.save();
  res.json(updatedEvent);
});

// @desc    Delete an event
// @route   DELETE /api/events/:id
// @access  Private (only the organizer who created it)
const deleteEvent = asyncHandler(async (req, res) => {
  const event = await Event.findById(req.params.id);

  if (!event) {
    throw new AppError("Event not found", 404);
  }

  if (event.organizer.toString() !== req.user._id.toString()) {
    throw new AppError("Not authorized to delete this event", 403);
  }

  await event.deleteOne();
  res.json({ message: "Event deleted successfully" });
});

module.exports = { createEvent, getEvents, getEventById, updateEvent, deleteEvent };
