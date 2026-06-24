/** @type {import('tailwindcss').Config} */
const tailwindcssAnimate = require('tailwindcss-animate');
module.exports = {
  darkMode: ["class"],
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive) / <alpha-value>)",
          foreground: "hsl(var(--destructive-foreground) / <alpha-value>)",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
        // Flight control theme colors
        "bg-primary": "#080A0E",
        "bg-secondary": "#0D1117",
        "bg-panel": "#111820",
        "bg-surface": "#1A2230",
        "bg-hover": "#243042",
        "bg-active": "#2D4055",
        "teal-primary": "#00C9A7",
        "teal-glow": "rgba(0, 201, 167, 0.15)",
        "green-hud": "#39FF14",
        "green-dim": "rgba(57, 255, 20, 0.6)",
        "amber-alert": "#FFB800",
        "red-danger": "#FF3B30",
        "red-glow": "rgba(255, 59, 48, 0.2)",
        "cyan-info": "#00D4FF",
        "cyan-dim": "rgba(0, 212, 255, 0.15)",
        "text-primary": "#E8ECF1",
        "text-secondary": "#8B95A5",
        "text-muted": "#4A5568",
        "text-inverse": "#080A0E",
        "border-default": "#1E2D3D",
        "border-hover": "#2D4055",
      },
      fontFamily: {
        sans: ['"Noto Sans SC"', '"Inter"', 'system-ui', 'sans-serif'],
        inter: ['"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
        hud: ['"Share Tech Mono"', '"JetBrains Mono"', 'monospace'],
        "noto": ['"Noto Sans SC"', '"Inter"', 'system-ui', 'sans-serif'],
        "share-tech": ['"Share Tech Mono"', 'monospace'],
      },
      borderRadius: {
        xl: "calc(var(--radius) + 4px)",
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        xs: "calc(var(--radius) - 6px)",
      },
      boxShadow: {
        xs: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
        "teal-glow": "0 0 12px rgba(0, 201, 167, 0.15)",
        "red-glow": "0 0 12px rgba(255, 59, 48, 0.2)",
        "amber-glow": "0 0 12px rgba(255, 184, 0, 0.15)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "caret-blink": {
          "0%,70%,100%": { opacity: "1" },
          "20%,50%": { opacity: "0" },
        },
        "pulse-green": {
          "0%, 100%": { opacity: "0.6" },
          "50%": { opacity: "1" },
        },
        "pulse-red": {
          "0%": { boxShadow: "0 0 0 0 rgba(255, 59, 48, 0.4)" },
          "70%": { boxShadow: "0 0 0 12px rgba(255, 59, 48, 0)" },
          "100%": { boxShadow: "0 0 0 0 rgba(255, 59, 48, 0)" },
        },
        "pulse-waypoint": {
          "0%, 100%": { transform: "scale(1)", opacity: "1" },
          "50%": { transform: "scale(1.3)", opacity: "0.5" },
        },
        "scanline": {
          "0%": { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(100%)" },
        },
        "blink-alert": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.3" },
        },
        "slide-in-right": {
          from: { transform: "translateX(100%)", opacity: "0" },
          to: { transform: "translateX(0)", opacity: "1" },
        },
        "slide-in-left": {
          from: { transform: "translateX(-100%)", opacity: "0" },
          to: { transform: "translateX(0)", opacity: "1" },
        },
        "slide-in-up": {
          from: { transform: "translateY(100%)", opacity: "0" },
          to: { transform: "translateY(0)", opacity: "1" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "dash-flow": {
          to: { strokeDashoffset: "-20" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "caret-blink": "caret-blink 1.25s ease-out infinite",
        "pulse-green": "pulse-green 2s ease-in-out infinite",
        "pulse-red": "pulse-red 1.5s ease-out infinite",
        "pulse-waypoint": "pulse-waypoint 2s ease-in-out infinite",
        "scanline": "scanline 8s linear infinite",
        "blink-alert": "blink-alert 0.5s step-end infinite",
        "slide-in-right": "slide-in-right 0.3s ease-out",
        "slide-in-left": "slide-in-left 0.3s ease-out",
        "slide-in-up": "slide-in-up 0.3s ease-out",
        "fade-in": "fade-in 0.2s ease-out",
        "dash-flow": "dash-flow 1s linear infinite",
      },
    },
  },
  plugins: [tailwindcssAnimate],
}



