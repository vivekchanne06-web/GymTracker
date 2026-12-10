import "dotenv/config";
import app from "./src/app.ts";
import connectDB from "./src/config/db.ts";
import WorkoutSession from "./src/models/workoutSession.model.ts";


await connectDB();

// Ensure workout session indexes exist before accepting requests
await WorkoutSession.createIndexes();


const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});