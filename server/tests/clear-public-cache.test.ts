import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import type { NextFunction, Request, Response } from "express";
import "dotenv/config";
import { clearPublicCacheOnWrite } from "../src/middleware/clear-public-cache.js";
import { LruCache, getCache, invalidateAllPublicCaches, setCacheBackend } from "../src/utils/cache.js";

const PUBLIC_KEYS = [
  "menu:full:global",
  "menu:categories",
  "menu:items:all:active:plain",
  "deals:global",
  "locations:all",
  "locations:active",
  "settings",
  "cms:home:en",
  "cms:home:ar",
  "jobs:public:all:500",
];
const PRIVATE_KEYS = ["dashboard:all", "admin-auth:someone"];

async function fill(): Promise<void> {
  for (const key of [...PUBLIC_KEYS, ...PRIVATE_KEYS]) await getCache().set(key, "\"old\"", 1800);
}

async function present(keys: string[]): Promise<string[]> {
  const found: string[] = [];
  for (const key of keys) if ((await getCache().get(key)) !== null) found.push(key);
  return found;
}

/** Runs the middleware, then lets the "route" reply with `status`. */
async function runWrite(method: string, path: string, status: number): Promise<void> {
  const req = { method, path } as Request;
  let statusCode = 200;
  const res = {
    get statusCode() { return statusCode; },
    status(code: number) { statusCode = code; return this; },
    json(body?: unknown) { return body as unknown as Response; },
  } as unknown as Response;
  let called = false;
  clearPublicCacheOnWrite(req, res, (() => { called = true; }) as NextFunction);
  assert.ok(called, "middleware always passes the request on");
  res.status(status).json({ success: status < 400 });
  // Let the async clears finish.
  await new Promise((resolve) => setImmediate(resolve));
}

describe("any admin save clears every public cache entry", () => {
  beforeEach(() => {
    setCacheBackend(new LruCache());
  });

  it("invalidateAllPublicCaches drops all public keys and keeps private ones", async () => {
    await fill();
    await invalidateAllPublicCaches();
    assert.deepEqual(await present(PUBLIC_KEYS), []);
    assert.deepEqual(await present(PRIVATE_KEYS), PRIVATE_KEYS);
  });

  for (const [method, path] of [["POST", "/jobs"], ["PUT", "/locations/b1"], ["PATCH", "/orders/1/status"], ["DELETE", "/menu/x"]]) {
    it(`clears after a successful ${method} ${path}`, async () => {
      await fill();
      await runWrite(method, path, 200);
      assert.deepEqual(await present(PUBLIC_KEYS), []);
    });
  }

  it("keeps the cache for reads, failed writes, and sign-in", async () => {
    await fill();
    await runWrite("GET", "/menu", 200);
    await runWrite("PUT", "/locations/b1", 400);
    await runWrite("POST", "/auth/login", 200);
    assert.deepEqual(await present(PUBLIC_KEYS), PUBLIC_KEYS);
  });
});
