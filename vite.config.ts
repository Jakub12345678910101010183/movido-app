import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vite";

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  envDir: path.resolve(import.meta.dirname),
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  // The SSR build only exists to prerender the marketing pages at build time
  // (scripts/prerender.mjs). It is written outside dist/public, so it is never
  // deployed.
  build: isSsrBuild ? {
    outDir: path.resolve(import.meta.dirname, "dist/server"),
    emptyOutDir: true,
    copyPublicDir: false,
    rollupOptions: {
      input: path.resolve(import.meta.dirname, "client", "src", "entry-server.tsx"),
    },
  } : {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // Split vendor libraries into their own long lived, cacheable chunks
        // so the app chunk is small and app deploys do not bust vendor caches.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return "vendor-react";
          if (id.includes("@supabase")) return "vendor-supabase";
          if (/[\\/]node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor|internmap|decimal\.js-light|react-smooth|recharts-scale|eventemitter3|lodash)[\\/]/.test(id)) return "vendor-charts";
          if (id.includes("@radix-ui") || id.includes("@floating-ui")) return "vendor-ui";
          if (id.includes("lucide-react")) return "vendor-icons";
          return "vendor";
        },
      },
    },
  },
  server: {
    host: true,
    allowedHosts: ["localhost", "127.0.0.1"],
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
  },
}));
