const express = require("express");
const router = express.Router();
const { createEvent, getEvents, getEventById, updateEvent, deleteEvent } = require("../controllers/eventController");
const { protect } = require("../middleware/authMiddleware");

router.route("/").post(protect, createEvent).get(getEvents);
router.route("/:id").get(getEventById).put(protect, updateEvent).delete(protect, deleteEvent);

module.exports = router;
