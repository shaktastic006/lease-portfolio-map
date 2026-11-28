import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Relative base so the build works on GitHub Pages under /lease-portfolio-map/ and locally.
export default defineConfig({ base: "./", plugins: [react()] });
