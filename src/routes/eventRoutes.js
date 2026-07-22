const express = require("express");
const router = express.Router();
const { createEvent, getEvents, getEventById } = require("../controllers/eventController");
const { protect } = require("../middleware/authMiddleware");

router.route("/").post(protect, createEvent).get(getEvents);
router.route("/:id").get(getEventById);

module.exports = router;
