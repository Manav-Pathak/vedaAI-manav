import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Local-only dev server. `/api` is proxied to the FastAPI backend so the
// browser talks to a single origin and no CORS handling is needed in dev.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: process.env.VITE_API_TARGET || "http://localhost:8000",
        changeOrigin: true,
      },
    },
  },
});
