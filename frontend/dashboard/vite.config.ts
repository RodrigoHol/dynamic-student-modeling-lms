import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-echarts": ["echarts", "vue-echarts"],
          "vendor-graph": ["cytoscape", "cytoscape-dagre", "dagre"],
          "vendor-ui": ["primevue", "@primeuix/themes"],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8007",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://localhost:8007",
        ws: true,
      },
    },
  },
});
