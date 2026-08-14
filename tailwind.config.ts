import type { Config } from "tailwindcss";

/**
 * Tailwind 配置：将原型 CSS 变量（src/index.css）映射为 theme.extend。
 * - darkMode 绑定 [data-theme="dark"]，与主题切换逻辑一致。
 * - 颜色、间距、圆角、字号、缓动全部引用 CSS 变量，保证单一来源、1:1 还原。
 * - 未使用的颜色不外泄硬编码 hex；仅在必要时使用白名单色值。
 */
const config: Config = {
  darkMode: ["selector", '[data-theme="dark"]'],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "var(--bg)",
        surface: "var(--surface)",
        "surface-warm": "var(--surface-warm)",
        fg: "var(--fg)",
        "fg-2": "var(--fg-2)",
        muted: "var(--muted)",
        meta: "var(--meta)",
        border: "var(--border)",
        "border-soft": "var(--border-soft)",
        accent: {
          DEFAULT: "var(--accent)",
          soft: "var(--accent-soft)",
          on: "var(--accent-on)",
          hover: "var(--accent-hover)",
          active: "var(--accent-active)",
        },
        success: {
          DEFAULT: "var(--success)",
          soft: "var(--success-soft)",
        },
        warn: {
          DEFAULT: "var(--warn)",
          soft: "var(--warn-soft)",
        },
        danger: {
          DEFAULT: "var(--danger)",
          soft: "var(--danger-soft)",
          on: "var(--danger-on)",
        },
        info: {
          DEFAULT: "var(--info)",
          soft: "var(--info-soft)",
        },
        scrim: "var(--scrim)",
      },
      fontFamily: {
        display: "var(--font-display)",
        body: "var(--font-body)",
        mono: "var(--font-mono)",
      },
      fontSize: {
        xs: "var(--text-xs)",
        sm: "var(--text-sm)",
        base: "var(--text-base)",
        lg: "var(--text-lg)",
        xl: "var(--text-xl)",
        "2xl": "var(--text-2xl)",
        "3xl": "var(--text-3xl)",
        "4xl": "var(--text-4xl)",
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        pill: "var(--radius-pill)",
      },
      boxShadow: {
        flat: "var(--elev-flat)",
        ring: "var(--elev-ring)",
        raised: "var(--elev-raised)",
        overlay: "var(--elev-overlay)",
        focus: "var(--focus-ring)",
      },
      transitionTimingFunction: {
        standard: "var(--ease-standard)",
      },
      transitionDuration: {
        fast: "var(--motion-fast)",
        base: "var(--motion-base)",
        slow: "var(--motion-slow)",
      },
      letterSpacing: {
        caps: "var(--tracking-caps)",
      },
      lineHeight: {
        body: "var(--leading-body)",
        tight: "var(--leading-tight)",
      },
      maxWidth: {
        container: "var(--container-max)",
      },
      spacing: {
        // 显式映射原型 --space-* 语义令牌（与 Tailwind 默认 4px 基底一致）
        "space-1": "var(--space-1)",
        "space-2": "var(--space-2)",
        "space-3": "var(--space-3)",
        "space-4": "var(--space-4)",
        "space-5": "var(--space-5)",
        "space-6": "var(--space-6)",
        "space-8": "var(--space-8)",
        "space-10": "var(--space-10)",
        "space-12": "var(--space-12)",
        "topbar-h": "var(--topbar-h)",
        "tabbar-h": "var(--tabbar-h)",
      },
    },
  },
  plugins: [],
};

export default config;
