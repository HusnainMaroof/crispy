import { cache } from "react";
import { mapStoreLocation, toStoreLocationCard, type StoreLocationCard } from "@/lib/storefront-locations";
import { STORE_CACHE_SECONDS, STORE_CACHE_TAGS } from "@/lib/store-cache";

export const loadStoreLocations = cache(async (): Promise<StoreLocationCard[]> => {
  try {
    const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";
    const res = await fetch(`${base}/api/store/locations`, {
      next: { revalidate: STORE_CACHE_SECONDS, tags: [STORE_CACHE_TAGS.locations] },
    });
    if (!res.ok) return [];
    const body = await res.json() as { data?: unknown };
    if (!Array.isArray(body.data)) return [];
    return body.data.flatMap((row) => {
      if (!row || typeof row !== "object") return [];
      const location = mapStoreLocation(row as Record<string, unknown>);
      return location ? [toStoreLocationCard(location)] : [];
    });
  } catch {
    return [];
  }
});
