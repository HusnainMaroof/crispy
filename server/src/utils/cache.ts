/**
 * Small cache for anonymous, non-personalized, read-only public data.
 *
 * NEVER cache: quotes, orders, customers, anything keyed to crispy_customer_id,
 * auth/session data, admin responses, or the checkout path.
 *
 * In-process LRU by default. With CACHE_REDIS_URL (+ CACHE_REDIS_TOKEN) set, a
 * shared Upstash-style REST backend is used so several server instances share
 * one cache. With only the in-process cache each instance has its own copy, so
 * an invalidation on one instance does not reach the others and the staleness
 * window there is bounded by the TTL. Run several API instances only with
 * CACHE_REDIS_URL set.
 */
import { logger } from "../middleware/logger.js";

export interface CacheBackend {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  del(key: string): Promise<void>;
  delByPrefix(prefix: string): Promise<void>;
}

type Entry = { value: string; expiresAt: number };

/** Insertion-ordered Map with expiry checks; oldest entries evicted first. */
export class LruCache implements CacheBackend {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly maxEntries = 500) {}

  async get(key: string): Promise<string | null> {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return null;
    }
    // Touch so a hot key is not the next eviction.
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (this.entries.has(key)) this.entries.delete(key);
    while (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next();
      if (oldest.done) break;
      this.entries.delete(oldest.value);
    }
    const ttlMs = ttlSeconds > 0 ? ttlSeconds * 1000 : -1;
    this.entries.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  async del(key: string): Promise<void> {
    this.entries.delete(key);
  }

  async delByPrefix(prefix: string): Promise<void> {
    for (const key of [...this.entries.keys()]) {
      if (key.startsWith(prefix)) this.entries.delete(key);
    }
  }
}

/** Upstash-style REST Redis: GET / set / DEL / SCAN for prefixes. */
class RedisRestCache implements CacheBackend {
  constructor(
    private readonly base: string,
    private readonly token: string,
  ) {}

  private async call(command: (string | number)[]): Promise<unknown> {
    const res = await fetch(this.base, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
    });
    if (!res.ok) throw new Error(`cache redis error ${res.status}`);
    const body = (await res.json()) as { result?: unknown };
    return body.result ?? null;
  }

  async get(key: string): Promise<string | null> {
    const result = await this.call(["GET", key]);
    return typeof result === "string" ? result : null;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    await this.call(["SET", key, value, "EX", ttlSeconds]);
  }

  async del(key: string): Promise<void> {
    await this.call(["DEL", key]);
  }

  async delByPrefix(prefix: string): Promise<void> {
    let cursor = "0";
    do {
      const result = (await this.call(["SCAN", cursor, "MATCH", `${prefix}*`, "COUNT", 200])) as [
        string,
        string[],
      ];
      cursor = result[0];
      if (result[1].length > 0) await this.call(["DEL", ...result[1]]);
    } while (cursor !== "0");
  }
}

let backend: CacheBackend | null = null;

function resolveBackend(): CacheBackend {
  const url = process.env.CACHE_REDIS_URL;
  const token = process.env.CACHE_REDIS_TOKEN;
  if (url && token) return new RedisRestCache(url, token);
  return new LruCache();
}

export function getCache(): CacheBackend {
  if (!backend) backend = resolveBackend();
  return backend;
}

/** Test seam, and the way a custom backend is installed at boot. */
export function setCacheBackend(next: CacheBackend | null): void {
  backend = next;
  inflight.clear();
}

/**
 * One in-flight load per key. A burst of cache misses must not each hit Postgres.
 * `generations` stops a load that started before an invalidation from writing
 * the old value back after `del` / `delByPrefix`.
 */
const inflight = new Map<string, Promise<unknown>>();
const generations = new Map<string, number>();

function generation(key: string): string {
  const parts: string[] = [];
  for (const [prefix, gen] of generations) {
    if (key === prefix || key.startsWith(prefix)) parts.push(`${prefix}:${gen}`);
  }
  return parts.join(",");
}

function bump(prefix: string): void {
  generations.set(prefix, (generations.get(prefix) ?? 0) + 1);
}

/**
 * Read-through helper. A cache failure never breaks a request: it falls back to
 * the loader, and a failed write-through is swallowed.
 */
export function cachedJson<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;

  // Captured before any await so an invalidation during the load cannot be
  // overwritten by this fill.
  const seen = generation(key);
  const request = (async () => {
    try {
      const hit = await getCache().get(key);
      if (hit !== null) {
        logger.debug({ key, hit: true }, "cache");
        return JSON.parse(hit) as T;
      }
    } catch {
      /* treat as a miss */
    }

    logger.info({ key, hit: false }, "cache fill");
    const value = await load();
    if (generation(key) === seen) {
      await getCache().set(key, JSON.stringify(value), ttlSeconds).catch(() => {});
    }
    return value;
  })();

  inflight.set(key, request);
  return request.finally(() => {
    if (inflight.get(key) === request) inflight.delete(key);
  });
}

// TTLs for public display data. Every admin write clears all of it (see
// invalidateAllPublicCaches and middleware/clear-public-cache.ts), so edits
// still show at once; the TTL is only the safety bound for a change that skips
// the API (a direct SQL edit, a seed script, another app on the same database)
// or, without CACHE_REDIS_URL, a write handled by another instance. A day,
// because each entry expires at its own time and every refill keeps the Neon
// compute awake for at least 5 minutes: at 30 minutes, steady crawler traffic
// still woke it about every 15. Next.js caches on top of this
// (client/lib/store-cache.ts), so the two limits can add up. Prices stay safe:
// the server re-prices every order line and never reads these entries for that.
const ONE_DAY_SECONDS = 24 * 60 * 60;
export const TTL_MENU_SECONDS = ONE_DAY_SECONDS;
export const TTL_LOCATIONS_SECONDS = ONE_DAY_SECONDS;
export const TTL_JOBS_SECONDS = ONE_DAY_SECONDS;
export const TTL_SETTINGS_SECONDS = ONE_DAY_SECONDS;
export const TTL_CMS_SECONDS = ONE_DAY_SECONDS;
// Staff auth is re-checked on every admin request so a deactivation or role
// change takes effect at once. A short cache cuts that per-request lookup; every
// profile write drops the entry via invalidateAdminAuth, so revocation is
// immediate on the instance that handles the write and bounded by this TTL on
// any other instance. Keep it short: this is a security boundary, not display
// data. Multi-instance deployments should set CACHE_REDIS_URL so invalidation
// propagates and revocation stays immediate across instances.
export const TTL_ADMIN_AUTH_SECONDS = 15;

// Dashboard stats are branch-scoped aggregates over the whole order history.
// The two revenue sums grow with the table, so the result is held briefly and
// dropped whenever an order is written. Short because a manager watching the
// dashboard during a shift expects a new order to show up quickly.
export const TTL_DASHBOARD_SECONDS = 30;

async function fire(action: () => Promise<void>): Promise<void> {
  try {
    await action();
  } catch {
    /* invalidation is best-effort; the TTL is the safety bound */
  }
}

/** Menu items, categories, and deals changed. */
export function invalidateCatalogueCache(): Promise<void> {
  bump("menu:");
  bump("deals:");
  return fire(async () => {
    await getCache().delByPrefix("menu:");
    await getCache().delByPrefix("deals:");
  });
}

/** A branch row changed (create, update, deactivate). */
export function invalidateLocationsCache(): Promise<void> {
  bump("locations:");
  return fire(() => getCache().delByPrefix("locations:"));
}

/** business_settings changed. */
export function invalidateSettingsCache(): Promise<void> {
  bump("settings");
  return fire(() => getCache().del("settings"));
}

/** A CMS section was patched, moved, or reset. */
export function invalidateCmsCache(): Promise<void> {
  bump("cms:");
  return fire(() => getCache().delByPrefix("cms:"));
}

/** A public job post changed. */
export function invalidateJobsCache(): Promise<void> {
  bump("jobs:public:");
  return fire(() => getCache().delByPrefix("jobs:public:"));
}

/**
 * Any successful admin save: drop every public entry. The specific helpers above
 * stay as the precise clear; this is the catch-all, so data cached under one
 * kind (a job post shows its branch name, a branch menu depends on its branch)
 * can never outlive a save of another kind. See middleware/clear-public-cache.ts.
 */
export async function invalidateAllPublicCaches(): Promise<void> {
  await Promise.all([
    invalidateCatalogueCache(),
    invalidateLocationsCache(),
    invalidateSettingsCache(),
    invalidateCmsCache(),
    invalidateJobsCache(),
  ]);
}

/** An order was created or its status moved, so the dashboard totals changed. */
export function invalidateDashboardCache(): Promise<void> {
  bump("dashboard:");
  return fire(() => getCache().delByPrefix("dashboard:"));
}

/** A staff profile changed (role, tabs, or the active flag). */
export function invalidateAdminAuth(adminId: string): Promise<void> {
  const key = `admin-auth:${adminId}`;
  bump(key);
  return fire(() => getCache().del(key));
}
