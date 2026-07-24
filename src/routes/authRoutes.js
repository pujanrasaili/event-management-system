const express = require("express");
const router = express.Router();
const { registerUser, loginUser, getMe, updateProfile } = require("../controllers/authController");
const { protect } = require("../middleware/authMiddleware");
const { registerValidationRules, loginValidationRules, updateProfileValidationRules } = require("../validators/authValidators");

router.post("/register", registerValidationRules, registerUser);
router.post("/login", loginValidationRules, loginUser);
router.get("/me", protect, getMe);
router.put("/profile", protect, updateProfileValidationRules, updateProfile);

module.exports = router;
