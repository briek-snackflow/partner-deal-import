import type { NextConfig } from "next";
import { MAX_UPLOAD_MB } from "./lib/limits";

// The file plus the form around it. Both limits are checked before our code
// runs, so a body over one of them only gets a bare server error.
const bodyLimit = `${MAX_UPLOAD_MB + 1}mb`;

const config: NextConfig = {
  experimental: {
    // A server action accepts 1 MB by default, too small for a full partner export.
    serverActions: { bodySizeLimit: bodyLimit },
    // proxy.ts has its own limit, 10 MB by default.
    proxyClientMaxBodySize: bodyLimit,
  },
};

export default config;
