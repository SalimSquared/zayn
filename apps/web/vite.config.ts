import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// KalamReader local dev frontend. The FastAPI backend runs on port 8765.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
  },
});
