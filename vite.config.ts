import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const remoteApi = env.VITE_REVIEW_API_URL?.trim();

  return {
    plugins: [react()],
    base: "/",
    server: remoteApi
      ? undefined
      : {
          proxy: {
            "/api": "http://127.0.0.1:8000",
          },
        },
  };
});
