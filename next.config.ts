import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 資料在硬碟檔案裡，隨時會被 AI 改動：頁面一律即時讀，不快取。
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
