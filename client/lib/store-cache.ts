/**
 * How long the storefront keeps public API data (CMS copy, branches, jobs) in
 * the Next.js data cache, and the tags that let an admin save clear it.
 *
 * Long on purpose: every page view used to refetch after 15 seconds, so crawler
 * and visitor traffic kept waking the Neon database. The admin proxy
 * (app/api/admin/[...path]/route.ts) clears every tag after each successful
 * save, so edits still show on the next page load.
 * The limit only matters for changes that skip the live admin (direct SQL, seeds,
 * a local admin on the same database).
 */
export const STORE_CACHE_SECONDS = 24 * 60 * 60;

export const STORE_CACHE_TAGS = {
  cms: "store-cms",
  jobs: "store-jobs",
  locations: "store-locations",
} as const;

type StoreCacheTag = (typeof STORE_CACHE_TAGS)[keyof typeof STORE_CACHE_TAGS];

/**
 * Which cached storefront data to clear after an admin write under
 * `/api/admin/<section>/...`. Every save clears everything: data under one kind
 * often shows another (a job post shows its branch name), and admin saves are
 * rare, so a precise map would only add ways to miss a case. Sign-in and
 * sign-out change no public data.
 */
export function storeTagsForAdminSection(section: string | undefined): StoreCacheTag[] {
  if (section === "auth") return [];
  return Object.values(STORE_CACHE_TAGS);
}
