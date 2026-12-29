import { defineConfig } from "vite";

// base: "./" keeps asset URLs relative so the build works on GitHub Pages
// (both user pages and project pages) without extra configuration.
export default defineConfig({
  base: "./",
  build: {
    target: "es2022",
    sourcemap: false,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
