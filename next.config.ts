import type { NextConfig } from "next";
import { MAX_UPLOAD_MB } from "./lib/limits";

const config: NextConfig = {
  experimental: {
    // A server action accepts 1 MB by default, too small for a full partner export.
    serverActions: { bodySizeLimit: `${MAX_UPLOAD_MB}mb` },
  },
};

export default config;
