import express from "express";
import cors from "cors";

import path from "node:path";
import { existsSync } from "node:fs";

import {
    notFound,
    errorHandler
} from "./middleware/error.middleware.ts";

import exerciseRoutes from "./routes/exercise.routes.ts";
import workoutPlanRoutes from "./routes/workoutPlan.routes.ts";
import workoutSessionRoutes from "./routes/workoutSession.routes.ts";
import workoutCalendarRoutes from "./routes/workoutCalendar.routes.ts";
import workoutHistoryRoutes from "./routes/workoutHistory.routes.ts";
import profileRoutes from "./routes/profile.routes.ts";
import bodyMeasurementRoutes from "./routes/bodyMeasurement.routes.ts";
import bodyAnalyticsRoutes from "./routes/bodyAnalytics.routes.ts";
import dashboardRoutes from "./routes/dashboard.routes.ts";

import {
    createAuthMiddleware
} from "./middleware/auth.middleware.ts";


const app = express();

const isProduction = process.env.NODE_ENV === "production";

const serveFrontend = process.env.SERVE_FRONTEND === "true";


// ==================== SECURITY ====================

app.disable("x-powered-by");

app.use((_req, res, next) => {

    res.set("X-Content-Type-Options", "nosniff");

    res.set("Referrer-Policy", "no-referrer");

    next();

});


// ==================== CORS ====================

const allowedOrigins = process.env.FRONTEND_ORIGINS
    ?.split(",")
    .map(origin => origin.trim())
    .filter(Boolean);

app.use(cors({
    origin: allowedOrigins ?? !isProduction
}));


// ==================== API CACHE CONTROL ====================

app.use("/api", (_req, res, next) => {

    res.set("Cache-Control", "no-store");

    next();

});


// ==================== REQUEST PARSING ====================

app.use(express.json());

app.use(express.urlencoded({ extended: true }));


// ==================== HEALTH CHECK ====================

const healthHandler: express.RequestHandler = (_req, res) => {

    res.set("Cache-Control", "no-store");

    res.status(200).json({
        success: true,
        message: "GymTracker API is running"
    });

};

app.get("/health", healthHandler);


// Preserve existing backend-only behavior and tests

if (!serveFrontend) {

    app.get("/", healthHandler);

}


// ==================== AUTHENTICATION ====================

app.use("/api", createAuthMiddleware());


// ==================== API ROUTES ====================

app.use("/api/exercises", exerciseRoutes);

app.use("/api/workout-plans", workoutPlanRoutes);

app.use("/api/workouts", workoutSessionRoutes);

app.use("/api/calendar", workoutCalendarRoutes);

app.use("/api/workout-history", workoutHistoryRoutes);

app.use("/api/profile", profileRoutes);

app.use("/api/body-measurements", bodyMeasurementRoutes);

app.use("/api/body-analytics", bodyAnalyticsRoutes);

app.use("/api/dashboard", dashboardRoutes);


// Unknown API routes must never return React HTML

app.use("/api", notFound);


// ==================== FRONTEND ====================

if (serveFrontend) {

    const frontendPath = path.resolve(
        process.cwd(),
        "../frontend/dist"
    );

    const indexPath = path.join(
        frontendPath,
        "index.html"
    );


    if (!existsSync(indexPath)) {

        throw new Error(
            "Frontend build not found. Build the frontend before starting GymTracker."
        );

    }


    // Preserve frontend security headers

    app.use((_req, res, next) => {

        res.set(
            "Content-Security-Policy",
            [
                "default-src 'self'",
                "script-src 'self'",
                "style-src 'self' 'unsafe-inline'",
                "connect-src 'self'",
                "img-src 'self' data:",
                "frame-ancestors 'none'",
                "base-uri 'none'",
                "form-action 'self'"
            ].join("; ")
        );

        next();

    });


    // Serve frontend assets

    app.use(express.static(frontendPath, {

        setHeaders: (res, filePath) => {

            const filename = path.basename(filePath);

            if ([
                "index.html",
                "sw.js",
                "manifest.webmanifest"
            ].includes(filename)) {

                res.set("Cache-Control", "no-cache");

            }

        }

    }));


    // React Router fallback — Express 5 syntax

    app.get("/{*splat}", (req, res, next) => {

        // Missing static files must return 404

        if (
            path.extname(req.path) ||
            req.path.startsWith("/assets/") ||
            !req.accepts("html")
        ) {

            next();

            return;

        }

        res.set("Cache-Control", "no-cache");

        res.sendFile(indexPath);

    });

}


// ==================== ERROR HANDLING ====================

app.use(notFound);

app.use(errorHandler);


export default app;