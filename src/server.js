require("dotenv").config();
const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const eventRoutes = require("./routes/eventRoutes");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");

// Connect to MongoDB Atlas
connectDB();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.get("/", (req, res) => {
  res.send("Event Management System API is running...");
});

app.use("/api/auth", authRoutes);
app.use("/api/events", eventRoutes);

// 404 handler — catches any request that didn't match a route above
app.use(notFound);

// Global error handler — MUST be the very last app.use(). Catches every
// error thrown or passed via next(error) from anywhere in the app.
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

try {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
} catch (error) {
  console.error("Failed to start the server:", error.message);
}
