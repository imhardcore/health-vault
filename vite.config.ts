import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath, URL } from "node:url";

/**
 * Vite 配置骨架：
 * - @vitejs/plugin-react：React 18 + Fast Refresh
 * - @ 别名 → src（与 tsconfig paths 对齐）
 * - vite-plugin-pwa：PWA 优先部署（Netlify 静态托管），registerType=autoUpdate
 *   manifest 仅占位，图标资源由前端工程师补齐后替换。Capacitor 后补，不在此影响。
 */
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg"],
      manifest: {
        name: "个人病例与健康管理系统",
        short_name: "健康档案",
        description: "个人/家庭病例与健康档案的本地加密管理",
        theme_color: "#0d9488",
        background_color: "#f6f8fa",
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: "icons/icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,woff2}"],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: {
    target: "es2020",
    sourcemap: true,
  },
});
