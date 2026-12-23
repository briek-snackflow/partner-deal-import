import { test } from "node:test";
import assert from "node:assert/strict";
import config from "../next.config.ts";
import { MAX_UPLOAD_MB } from "./limits.ts";

// A file of the size the page promises, plus the form around it, must get through
// both the proxy and the server action. Each has its own limit, 10 MB and 1 MB by
// default, and a body over either fails before our code runs.
const megabytes = (limit: unknown) => Number(String(limit).replace(/mb$/i, ""));

test("an upload at the limit fits through the proxy and the server action", () => {
  const { proxyClientMaxBodySize, serverActions } = config.experimental ?? {};
  assert.ok(megabytes(proxyClientMaxBodySize) > MAX_UPLOAD_MB, `proxy limit is ${proxyClientMaxBodySize ?? "the default 10 MB"}`);
  assert.ok(megabytes(serverActions?.bodySizeLimit) > MAX_UPLOAD_MB, `action limit is ${serverActions?.bodySizeLimit}`);
});
