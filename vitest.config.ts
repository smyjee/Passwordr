import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
    },
  },
  test: {
    include: ["client/src/**/*.test.ts", "*.test.ts"],
    environment: "node",
    testTimeout: 20000,
  },
});
