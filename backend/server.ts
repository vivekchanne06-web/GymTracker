import "dotenv/config";
import { resumePendingDeletions } from "./src/services/authUser.service.ts";
import { prepareReleaseDatabase } from "./src/config/releaseDatabase.ts";

import { ownershipReady } from "./src/migrations/ownership.ts";
import { Entry, Usage } from "./src/services/coach/storage.ts";
import DailyActivity from "./src/models/dailyActivity.model.ts";
import app from "./src/app.ts";
import connectDB from "./src/config/db.ts";

import User from "./src/models/user.model.ts";
import AuthSession from "./src/models/authSession.model.ts";
import OAuthTransaction from "./src/models/oauthTransaction.model.ts";
import AIRecommendationHistory from "./src/models/aiRecommendation.model.ts";
import CustomExercise from "./src/models/customExercise.model.ts";
import { workoutProgramsReady } from "./src/migrations/workoutPrograms.ts";
import { workoutSessionIndexesReady } from "./src/migrations/workoutSessions.ts";

const PORT = process.env.PORT || 3000;

const startServer = async (): Promise<void> => {
  try {
    console.log("Connecting to MongoDB...");
    await connectDB(true);
    if (process.env.NODE_ENV === "production") await prepareReleaseDatabase();

    console.log("Creating authentication, custom exercise and AI history indexes...");
    await Promise.all([
      Entry.createIndexes(), Usage.createIndexes(), DailyActivity.createIndexes(),
      User.createIndexes(),
      AuthSession.createIndexes(),
      OAuthTransaction.createIndexes(),
      CustomExercise.createIndexes(),
      AIRecommendationHistory.createIndexes(),
    ]);

    console.log("Checking database ownership...");
    app.locals.ownershipPending = !(
      (await ownershipReady()) && (await workoutProgramsReady()) &&
      (await workoutSessionIndexesReady())
    );

    if (app.locals.ownershipPending) {
      console.warn(
        "Personal APIs unavailable until required migrations are completed",
      );
    }

    if (process.env.NODE_ENV === "production" && !app.locals.ownershipPending) {
      await resumePendingDeletions();
    }

    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  } catch (error) {
    console.error(
      "Server startup failed:",
      error instanceof Error ? error.name : "Unknown error",
    );
    process.exit(1);
  }
};

await startServer();
