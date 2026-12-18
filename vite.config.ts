import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The demo is built from demo/ into demo-dist/ for GitHub Pages.
export default defineConfig({
  root: "demo",
  base: "./",
  plugins: [react()],
  build: { outDir: "../demo-dist", emptyOutDir: true },
});
