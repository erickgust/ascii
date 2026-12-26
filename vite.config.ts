import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";

export default defineConfig({
  fmt: {
    sortTailwindcss: { stylesheet: "./src/index.css" },
  },
  lint: {
    plugins: ["react", "typescript", "oxc"],
    rules: {
      "react/rules-of-hooks": "error",
      "react/only-export-components": [
        "warn",
        {
          allowConstantExport: true,
        },
      ],
      "vite-plus/prefer-vite-plus-imports": "error",
    },
    options: {
      typeAware: true,
      typeCheck: true,
    },
    jsPlugins: [
      {
        name: "vite-plus",
        specifier: "vite-plus/oxlint-plugin",
      },
    ],
  },
  test: {
    dir: "src",
    projects: [
      { test: { name: "unit", include: ["**/*.test.ts"] } },
      {
        test: {
          name: "browser",
          include: ["**/*.browser.test.tsx"],
          browser: {
            enabled: true,
            headless: true,
            screenshotFailures: false,
            provider: playwright(),
            instances: [
              { browser: "chromium" },
              { browser: "firefox", include: ["**/frameWorker.browser.test.tsx"] },
            ],
          },
        },
      },
    ],
  },
  worker: { format: "es" },
  optimizeDeps: { include: ["fflate", "mediabunny"] },
  plugins: lazyPlugins(() => [react(), tailwindcss()]),
});
