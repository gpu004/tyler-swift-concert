import { defineConfig } from "vite";

export default defineConfig({
  build: {
    target: "es2024",
    rolldownOptions: { input: ["index.html", "play/index.html", "404.html"] },
  },
  server: { fs: { allow: [".."] } },
});
