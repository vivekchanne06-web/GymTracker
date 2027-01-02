import { requireEligible } from "./config/testers.ts";
import activityRoutes from "./routes/activity.routes.ts";
import express from "express";
import { getTrustedOrigins } from "./config/origins.ts";
import { createCorsMiddleware } from "./middleware/cors.middleware.ts";
import { createCsrfMiddleware } from "./middleware/csrf.middleware.ts";
import { apiLimiter } from "./middleware/rateLimit.middleware.ts";
import { requireAuth } from "./middleware/requireAuth.middleware.ts";
import authRoutes from "./routes/auth.routes.ts";

import path from "node:path";
import { existsSync } from "node:fs";

import {
    notFound,
    errorHandler
} from "./middleware/error.middleware.ts";

import exerciseRoutes from "./routes/exercise.routes.ts";
import customExerciseRoutes from "./routes/customExercise.routes.ts";
import workoutPlanRoutes from "./routes/workoutPlan.routes.ts";
import workoutSessionRoutes from "./routes/workoutSession.routes.ts";
import workoutCalendarRoutes from "./routes/workoutCalendar.routes.ts";
import workoutHistoryRoutes from "./routes/workoutHistory.routes.ts";
import profileRoutes from "./routes/profile.routes.ts";
import aiRoutes from "./routes/ai.routes.ts";
import bodyMeasurementRoutes from "./routes/bodyMeasurement.routes.ts";
import bodyAnalyticsRoutes from "./routes/bodyAnalytics.routes.ts";
import analyticsRoutes from "./routes/analytics.routes.ts";
import dashboardRoutes from "./routes/dashboard.routes.ts";
import workoutProgramRoutes from "./routes/workoutProgram.routes.ts";

import { observe, validateKeys, coordinateWrites, ownerLimit } from "./middleware/security.ts";
import { productionProxy } from "./config/production.ts";
import mongoose from "mongoose";

const app = express();
app.use(observe);
if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", productionProxy());
    app.use((req, res, next) => {
        // The platform probes readiness directly, without an end-user TLS session.
        if (req.method === "GET" && ["/ready", "/health"].includes(req.path)) return next();
        if (!req.secure) return res.sendStatus(403);
        next();
    });
}

const serveFrontend = process.env.SERVE_FRONTEND === "true";


// ==================== SECURITY ====================

app.disable("x-powered-by");

app.use((_req, res, next) => {

    res.set("X-Content-Type-Options", "nosniff");

    res.set("Referrer-Policy", "no-referrer");

    next();

});


// ==================== CORS ====================

const origins = getTrustedOrigins();
app.use(createCorsMiddleware(origins));

// ==================== API CACHE CONTROL ====================

app.use("/api", (_req, res, next) => {

    res.set("Cache-Control", "no-store");

    next();

});


// ==================== REQUEST PARSING ====================

app.use("/api", apiLimiter, createCsrfMiddleware(origins), express.json({ limit: "100kb", inflate: false }));


// ==================== HEALTH CHECK ====================

const healthHandler: express.RequestHandler = (_req, res) => {

    res.set("Cache-Control", "no-store");

    res.status(200).json({
        success: true,
        message: "GymTracker API is running"
    });

};

app.get("/health", healthHandler);
app.get("/ready", (_req, res) => {
    const ready = mongoose.connection.readyState === 1 && app.locals.ownershipPending === false;
    res.set("Cache-Control", "no-store").status(ready ? 200 : 503).json({ ready });
});


// Preserve existing backend-only behavior and tests

if (!serveFrontend) {

    app.get("/", healthHandler);

}


// ==================== AUTHENTICATION ====================

app.use("/api/v1/auth", authRoutes);

const api = express.Router();
api.use(requireAuth, validateKeys, coordinateWrites);
api.use((_req, res, next) => {
    if (app.locals.ownershipPending) {
        res.status(503).json({ success: false, message: "Personal data temporarily unavailable" });
        return;
    }
    next();
});
api.use(requireEligible);
api.use("/account/export", ownerLimit(60));
api.use("/ai/coach", ownerLimit(60));
const workoutLimit = ownerLimit(180);
api.use("/workouts", (req, res, next) =>
    ["GET", "HEAD"].includes(req.method) ? next() : workoutLimit(req, res, next));
api.use("/", profileRoutes);
api.use("/ai", aiRoutes);
api.use("/exercises", exerciseRoutes);
api.use("/custom-exercises", customExerciseRoutes);

api.use("/", workoutProgramRoutes);

api.use("/workout-plans", workoutPlanRoutes)

api.use("/workouts", workoutSessionRoutes);

api.use("/calendar", workoutCalendarRoutes);

api.use("/workout-history", workoutHistoryRoutes);

api.use("/body-measurements", bodyMeasurementRoutes);

api.use("/body-analytics", bodyAnalyticsRoutes);

api.use("/dashboard", dashboardRoutes);
api.use("/activity", activityRoutes);
api.use("/analytics", analyticsRoutes);



// Unknown API routes must never return React HTML

app.use(["/api/v1", "/api"], api);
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
                _req.path === "/tester.html" ? "form-action 'self' https://accounts.google.com" : "form-action 'self'"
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