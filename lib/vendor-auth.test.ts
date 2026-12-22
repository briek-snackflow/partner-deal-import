import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { checkVendor } from "./vendor-auth.ts";

const basic = (user: string, password: string) => `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`;

describe("vendor login", () => {
  test("the right password opens the vendor pages, whatever the user name", () => {
    assert.equal(checkVendor(basic("vendor", "s3cret:with colon"), "s3cret:with colon", true), "ok");
    assert.equal(checkVendor(basic("", "s3cret"), "s3cret", true), "ok");
  });

  test("a wrong, missing or malformed login asks again", () => {
    assert.equal(checkVendor(basic("vendor", "wrong"), "s3cret", true), "ask");
    assert.equal(checkVendor(basic("vendor", ""), "s3cret", true), "ask");
    assert.equal(checkVendor(null, "s3cret", true), "ask");
    assert.equal(checkVendor("Bearer s3cret", "s3cret", true), "ask");
    assert.equal(checkVendor(`Basic ${Buffer.from("s3cret").toString("base64")}`, "s3cret", true), "ask", "no colon");
  });

  test("without a password: open in development, closed in production", () => {
    assert.equal(checkVendor(null, undefined, false), "ok");
    assert.equal(checkVendor(null, undefined, true), "not configured");
    assert.equal(checkVendor(basic("vendor", "anything"), "", true), "not configured");
  });
});
