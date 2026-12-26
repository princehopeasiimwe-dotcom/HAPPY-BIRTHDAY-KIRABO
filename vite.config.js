import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import book from "./api/book.js";

// Makes /api/book work in `npm run dev` and `npm run preview`.
// On Vercel, api/book.js is deployed as a function automatically.
const bookApi = {
  name: "book-api",
  configureServer(server) { server.middlewares.use("/api/book", book); },
  configurePreviewServer(server) { server.middlewares.use("/api/book", book); }
};

export default defineConfig({
  plugins: [react(), bookApi],
  server: { host: "0.0.0.0" }
});