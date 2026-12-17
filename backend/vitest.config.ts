import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {

        // Execute tests in Node.js
        environment: "node",
        env: { FRONTEND_ORIGINS: "http://localhost:5173" },

        // Locate all test files
        include: ["src/tests/**/*.test.ts"],

        // Keep test environments isolated
        isolate: true,

        // Run test files sequentially
        fileParallelism: false,

        // Maximum execution time for individual tests
        testTimeout: 30000,

        // Allow sufficient time for MongoDB initialization
        hookTimeout: 180000,

        // Code coverage configuration
        coverage: {

            provider: "v8",

            // Coverage report formats
            reporter: [
                "text",
                "html",
                "lcov",
                "json-summary"
            ],

            // Source files included in coverage
            include: [
                "src/**/*.ts"
            ],

            // Files excluded from coverage
            exclude: [
                "src/tests/**",
                "src/types/**",
                "src/seeds/**"
            ],

            // Coverage report output directory
            reportsDirectory: "./coverage",

            // Remove previous coverage reports
            clean: true,

            // Minimum required coverage (CI quality gate)
            thresholds: {
                statements: 90,
                branches: 80,
                functions: 95,
                lines: 90
            }

        }

    }
});