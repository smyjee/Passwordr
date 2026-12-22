import { defineConfig } from "vitest/config";
import path from "path";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()], // JSX in *.test.tsx
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
    },
  },
  test: {
    include: ["client/src/**/*.test.{ts,tsx}", "*.test.ts"],
    environment: "node",
    testTimeout: 20000,
  },
});
