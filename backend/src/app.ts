import express from "express";
import cors from "cors";
import {notFound,errorHandler} from "./middleware/error.middleware.ts";
import exerciseRoutes from "./routes/exercise.routes.ts";
import workoutPlanRoutes from "./routes/workoutPlan.routes.ts";
import workoutSessionRoutes from "./routes/workoutSession.routes.ts";
import workoutCalendarRoutes from "./routes/workoutCalendar.routes.ts";
import workoutHistoryRoutes from "./routes/workoutHistory.routes.ts";
import profileRoutes from "./routes/profile.routes.ts";
import bodyMeasurementRoutes from "./routes/bodyMeasurement.routes.ts";
import bodyAnalyticsRoutes from "./routes/bodyAnalytics.routes.ts";
import dashboardRoutes from "./routes/dashboard.routes.ts";
import { createAuthMiddleware } from "./middleware/auth.middleware.ts";

const app = express();


app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "GymTracker API is running",
    });
});

// Protect all API endpoints
app.use("/api", createAuthMiddleware());


// Exercise API routes
app.use("/api/exercises", exerciseRoutes);

// Workout Plan API routes
app.use("/api/workout-plans", workoutPlanRoutes);

// Workout Session API routes
app.use("/api/workouts", workoutSessionRoutes);

// Workout Calendar API routes
app.use("/api/calendar", workoutCalendarRoutes);

// Workout History API routes
app.use("/api/workout-history", workoutHistoryRoutes);

// Profile API routes
app.use("/api/profile", profileRoutes);

// Body Measurement API routes
app.use("/api/body-measurements", bodyMeasurementRoutes);

// Body Analytics API routes
app.use("/api/body-analytics", bodyAnalyticsRoutes);

// Dashboard API routes
app.use("/api/dashboard", dashboardRoutes);

// Handle unknown routes
app.use(notFound);

// Global error handler must be last
app.use(errorHandler);


export default app;