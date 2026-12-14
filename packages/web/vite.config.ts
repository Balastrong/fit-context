import { fileURLToPath } from "node:url";

import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ command, mode }) => {
  if (command === "serve" && process.env.GARMIN_PERSONAL_API_KEY === undefined) {
    const root = fileURLToPath(new URL("../../", import.meta.url));
    const { GARMIN_PERSONAL_API_KEY } = loadEnv(mode, root, "GARMIN_PERSONAL_API_KEY");
    if (GARMIN_PERSONAL_API_KEY !== undefined) process.env.GARMIN_PERSONAL_API_KEY = GARMIN_PERSONAL_API_KEY;
  }
  return {
    server: { port: 3000, host: "127.0.0.1" },
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    plugins: [tailwindcss(), tanstackStart(), nitro(), react()],
  };
});
