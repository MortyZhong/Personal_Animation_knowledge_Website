import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  base: "/Personal_Animation_knowledge_Website/",
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8000",
    },
  },
});
