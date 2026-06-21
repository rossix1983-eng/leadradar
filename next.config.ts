import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Pin the workspace root to this project so Turbopack doesn't pick up a
  // stray parent-directory lockfile when inferring the root.
  turbopack: {
    root: path.resolve(import.meta.dirname),
  },
};

export default nextConfig;
