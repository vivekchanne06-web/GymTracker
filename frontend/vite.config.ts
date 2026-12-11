import react from "@vitejs/plugin-react";

import { defineConfig } from "vite";

import tailwindcss from "@tailwindcss/vite";


export default defineConfig(({ mode }) => ({

    plugins: [
        react(),
        tailwindcss()
    ],


    // Development API proxy

    server: {

        proxy: {

            "/api": {

                target: "http://localhost:3000",

                changeOrigin: true

            }

        }

    },


    // Isolated browser testing

    ...(mode === "e2e" && {

        define: {

            "import.meta.env.VITE_API_BASE_URL":
                JSON.stringify("/api")

        },

        build: {

            outDir: "dist-e2e"

        }

    })

}));