import "dotenv/config";
import dns from "node:dns";
import app from "./src/app.ts";
import connectDB from "./src/config/db.ts";

dns.setServers(["1.1.1.1", "8.8.8.8"]);

await connectDB();

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});