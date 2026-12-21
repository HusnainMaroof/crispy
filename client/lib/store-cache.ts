/**
 * How long the storefront keeps public API data (CMS copy, branches, jobs) in
 * the Next.js data cache, and the tags that let an admin save clear it.
 *
 * Long on purpose: every page view used to refetch after 15 seconds, so crawler
 * and visitor traffic kept waking the Neon database. The admin proxy
 * (app/api/admin/[...path]/route.ts) clears the matching tag after each
 * successful save, so edits still show on the next page load.
 */
export const STORE_CACHE_SECONDS = 600;

export const STORE_CACHE_TAGS = {
  cms: "store-cms",
  jobs: "store-jobs",
  locations: "store-locations",
} as const;

type StoreCacheTag = (typeof STORE_CACHE_TAGS)[keyof typeof STORE_CACHE_TAGS];

/**
 * Which cached storefront data an admin write under `/api/admin/<section>/...`
 * can change. Branch edits also touch jobs, since a post shows its branch name.
 */
export function storeTagsForAdminSection(section: string | undefined): StoreCacheTag[] {
  switch (section) {
    case "cms":
      return [STORE_CACHE_TAGS.cms];
    case "jobs":
      return [STORE_CACHE_TAGS.jobs];
    case "locations":
      return [STORE_CACHE_TAGS.locations, STORE_CACHE_TAGS.jobs];
    default:
      return [];
  }
}
