import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { registerWebAdapters } from "./adapters/web";
import "./index.css";

/**
 * 主题初始化：在首屏渲染前注入 data-theme / data-fontscale / data-contrast，
 * 避免暗色闪烁（FOUC）。策略：localStorage 优先，否则跟随系统 prefers-color-scheme。
 * 与 src/index.css 中 [data-theme="dark"] 等选择器保持一致。
 */
function initTheme(): void {
  const root = document.documentElement;
  const stored = localStorage.getItem("theme"); // "light" | "dark" | null
  const prefersDark = window.matchMedia(
    "(prefers-color-scheme: dark)"
  ).matches;
  const theme = stored ?? (prefersDark ? "dark" : "light");
  root.dataset.theme = theme;

  const fontscale = localStorage.getItem("fontscale"); // "normal" | "large"
  if (fontscale) root.dataset.fontscale = fontscale;

  const contrast = localStorage.getItem("contrast"); // "normal" | "high"
  if (contrast) root.dataset.contrast = contrast;

  const density = localStorage.getItem("density"); // "normal" | "compact"
  if (density) root.dataset.density = density;
}

/**
 * 注入 5 个 Web adapter（storage / crypto / router / chart / platform）。
 * 必须在任何 domain / store 调用之前执行，否则 getStorage() 等会抛「未注册」。
 * Mini 端阶段 2 在同一位置换成 registerMiniAdapters()，其余代码零改动。
 */
registerWebAdapters();
initTheme();

const container = document.getElementById("root");
if (!container) throw new Error("Root element #root not found");

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);
