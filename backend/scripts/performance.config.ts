import { defineConfig } from "vitest/config";

// Separate opt-in suite. Never used by production or normal regression runs.
export default defineConfig({
    test: {
        include: ["scripts/performance/*.test.ts"],
        environment: "node",
        env: { NODE_ENV: "test", FRONTEND_ORIGINS: "http://localhost:5173" },
        testTimeout: 480_000,
        hookTimeout: 180_000,
        fileParallelism: false,
    },
});
