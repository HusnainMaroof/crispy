import type { NextFunction, Request, Response } from "express";
import { invalidateAllPublicCaches } from "../utils/cache.js";

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * After any successful admin write, clear every public cache entry.
 *
 * Public data is cached for a long time (utils/cache.ts) so visitor and crawler
 * traffic does not keep waking the database. This keeps that safe: whatever an
 * admin saves, the next public read is fresh.
 *
 * Runs as the reply is sent, after the write has committed, so a read that
 * starts after the save cannot refill the cache with the old value. Sign-in and
 * sign-out are skipped: they change no public data.
 */
export function clearPublicCacheOnWrite(req: Request, res: Response, next: NextFunction): void {
  if (READ_METHODS.has(req.method) || req.path.startsWith("/auth")) {
    next();
    return;
  }
  const send = res.json.bind(res);
  res.json = ((body?: unknown) => {
    if (res.statusCode < 400) void invalidateAllPublicCaches();
    return send(body);
  }) as Response["json"];
  next();
}
