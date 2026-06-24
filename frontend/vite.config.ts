import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { inspectAttr } from 'plugin-inspect-react-code'

const appBackendTarget = process.env.VITE_APP_API_TARGET || 'http://localhost:8080';
const legacyBackendTarget = process.env.VITE_LEGACY_API_TARGET || appBackendTarget;
const flightControlTarget = process.env.VITE_FC_API_TARGET || 'http://localhost:8081';

const appProxy = {
  target: appBackendTarget,
  changeOrigin: true,
};

const legacyProxy = {
  target: legacyBackendTarget,
  changeOrigin: true,
};

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [inspectAttr(), react()],
  server: {
    port: 3000,
    proxy: {
      '/auth': appProxy,
      '/permission': appProxy,
      '/admin': appProxy,
      '/user': appProxy,
      '/business': appProxy,
      '/fc': {
        target: flightControlTarget,
        changeOrigin: true,
      },
      '/manage': legacyProxy,
      '/map': legacyProxy,
      '/wayline': legacyProxy,
      '/control': legacyProxy,
      '/media': legacyProxy,
      '/media-archive': legacyProxy,
      '/sys': legacyProxy,
      '/slope': legacyProxy,
      '/om': legacyProxy,
      '/am': legacyProxy,
      '/uzb': legacyProxy,
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});