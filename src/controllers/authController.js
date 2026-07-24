const User = require("../models/User");
const generateToken = require("../utils/generateToken");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
const registerUser = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  const userExists = await User.findOne({ email });
  if (userExists) {
    throw new AppError("User already exists with this email", 400);
  }

  const user = await User.create({ name, email, password });

  res.status(201).json({
    _id: user._id,
    name: user.name,
    email: user.email,
    token: generateToken(user._id),
  });
});

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
const loginUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email });

  if (user && (await user.matchPassword(password))) {
    res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      token: generateToken(user._id),
    });
  } else {
    throw new AppError("Invalid email or password", 401);
  }
});

// @desc    Get logged-in user's own profile
// @route   GET /api/auth/me
// @access  Private (requires token)
const getMe = asyncHandler(async (req, res) => {
  // req.user was already fetched and attached by the "protect" middleware,
  // using the id stored inside the JWT token — no email/password needed here.
  res.json(req.user);
});

// @desc    Update logged-in user's own profile (name, email, and/or password)
// @route   PUT /api/auth/profile
// @access  Private (requires token)
const updateProfile = asyncHandler(async (req, res) => {
  // findById using req.user._id (from the token) — NOT from req.body or
  // req.params. This guarantees a user can only ever update THEMSELVES,
  // no matter what id they might try to sneak into the request.
  const user = await User.findById(req.user._id);

  if (!user) {
    throw new AppError("User not found", 404);
  }

  const { name, email, password } = req.body;

  // Only overwrite a field if it was actually sent in the request body.
  // This is what makes it a "partial update" — sending just { name: "X" }
  // leaves email and password completely untouched.
  if (name) user.name = name;

  if (email && email !== user.email) {
    // Changing email? Make sure no OTHER user already has it.
    const emailTaken = await User.findOne({ email });
    if (emailTaken) {
      throw new AppError("Email already in use by another account", 400);
    }
    user.email = email;
  }

  if (password) {
    // Just assign it — the pre("save") hook in User.js automatically
    // detects this change (isModified("password")) and hashes it for us.
    user.password = password;
  }

  const updatedUser = await user.save();

  res.json({
    _id: updatedUser._id,
    name: updatedUser.name,
    email: updatedUser.email,
    token: generateToken(updatedUser._id), // fresh token, in case email changed
  });
});

module.exports = { registerUser, loginUser, getMe, updateProfile };
