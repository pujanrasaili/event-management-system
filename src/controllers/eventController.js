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

// @desc    Get all events
// @route   GET /api/events
// @access  Public
const getEvents = asyncHandler(async (req, res) => {
  const events = await Event.find().populate("organizer", "name email").sort({ date: 1 });
  res.json(events);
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
