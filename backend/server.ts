import "dotenv/config";
import app from "./src/app.ts";
import connectDB from "./src/config/db.ts";

const PORT = process.env.PORT || 3000;

const startServer = async (): Promise<void> => {
    try {
        await connectDB();

        app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`);
        });

    } catch {
        console.error("Server startup failed");
        process.exit(1);
    }
};

await startServer();