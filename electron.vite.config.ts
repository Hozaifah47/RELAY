import { defineConfig } from "electron-vite";
export default defineConfig({
  main: {
    build: {
      externalizeDeps: false,
      rollupOptions: {
        input: { index: "src/main/index.ts", worker: "src/core/worker.ts" },
      },
    },
  },
  preload: { build: { externalizeDeps: false } },
  renderer: { server: { host: "127.0.0.1" } },
});
