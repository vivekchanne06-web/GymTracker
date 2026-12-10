import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({mode}) => ({
    plugins: [react(), tailwindcss()],
    // Browser tests can only use their own same-origin temporary API.
    ...(mode === "e2e" && {
        define: {"import.meta.env.VITE_API_BASE_URL": JSON.stringify("/api")},
        build: {outDir: "dist-e2e"}
    })
}));
