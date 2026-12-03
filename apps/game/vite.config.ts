import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * One Vite config builds both halves: the React Three Fiber client (served as static
 * assets) and the Worker with its Durable Objects. In `vite dev`, the Cloudflare plugin
 * runs the Worker inside workerd, so WebSockets and Durable Objects work locally exactly
 * as in production.
 */
export default defineConfig({
  plugins: [react(), cloudflare()],
  server: {
    // Lets phones on the same Wi-Fi open the dev server for quick real-device checks.
    host: true,
  },
});
