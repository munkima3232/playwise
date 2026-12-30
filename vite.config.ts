import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync("./package.json", "utf-8"));

export default defineConfig({
  base: "./",
  define: {
    __APP_VERSION__: JSON.stringify("v" + pkg.version),
  },
  plugins: [react()],
  server: { port: 5173, open: false },
});
