import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import { loadEnv } from "vite";

export default defineConfig(({ mode }) => ({
  test: {
    projects: [
      {
        plugins: [tsconfigPaths(), react()],
        test: {
          name: "unit",
          environment: "jsdom",
          include: ["src/{lib,app,components}/**/*.test.{ts,tsx}"],
          unstubGlobals: true,
        },
      },
      {
        plugins: [tsconfigPaths()],
        test: {
          name: "integrasi",
          environment: "node",
          include: ["tests/**/*.test.ts"],
          env: loadEnv(mode, process.cwd(), ""),
          setupFiles: ["./tests/setup-integrasi.ts"],
          fileParallelism: false,
          unstubGlobals: true,
          testTimeout: 20000,
          hookTimeout: 20000,
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["src/lib/**/*.ts", "src/app/**/actions.ts"],
      exclude: [
        "src/lib/prisma.ts",
        "src/lib/auth.ts",
        "src/lib/**/*.test.ts",
        "src/lib/tipe.ts",
        "src/lib/status-form.ts",
      ],
      reporter: ["text", "html"],
      thresholds: {
        lines: 70,
        branches: 60,
      },
    },
  },
}));
