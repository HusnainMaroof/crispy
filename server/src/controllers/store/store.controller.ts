import type { Request, Response } from "express";
import { getLocations, getLocationById, getSettings } from "../../services/store.service.js";
import { getPublicCmsPage } from "../../services/cms.service.js";
import { resolveLocale } from "../../config/locales.js";
import { NotFoundException } from "../../utils/app-error.js";
import { sendSuccess } from "../../utils/response.js";
import { envConfig } from "../../config/env.js";

const COOKIE_OPTIONS = {
  httpOnly: true,
  maxAge: 90 * 24 * 60 * 60 * 1000,
  secure: envConfig.SERVER.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

/**
 * One branch, read from the cached branch list rather than its own query. The
 * list is cleared on every branch write, so a just-edited branch is current, and
 * a visitor opening a page no longer wakes the database for a single row. An id
 * missing from the list falls back to the database, which answers the 404.
 */
async function findPublicLocation(id: string) {
  const all = await getLocations({ cache: true });
  return all.find((location) => location.id === id) ?? getLocationById(id);
}

export const StoreController = {
  // Anonymous public reads: lag-tolerant, so the replica and the cache are
  // allowed. Single-branch reads come from the cached list (filled from the
  // primary and cleared on every branch write), so a branch a visitor just
  // picked is readable immediately.
  async locations(_req: Request, res: Response) {
    const locations = await getLocations({ read: true, cache: true });
    sendSuccess(res, locations);
  },

  async locationById(req: Request, res: Response) {
    const location = await findPublicLocation(req.params.id as string);
    sendSuccess(res, location);
  },

  async myLocation(req: Request, res: Response) {
    const id = req.cookies?.crispy_location_id;
    if (!id) {
      sendSuccess(res, null);
      return;
    }
    try {
      const location = await findPublicLocation(id);
      if (location.status !== "active") {
        sendSuccess(res, null);
        return;
      }
      sendSuccess(res, location);
    } catch {
      sendSuccess(res, null);
    }
  },

  async setLocation(req: Request, res: Response) {
    const location = await findPublicLocation(req.body.location_id);
    if (location.status !== "active") throw new NotFoundException("Location not found");
    res.cookie("crispy_location_id", location.id, COOKIE_OPTIONS);
    sendSuccess(res, location);
  },

  async settings(_req: Request, res: Response) {
    const settings = await getSettings({ read: true, cache: true });
    sendSuccess(res, settings);
  },

  async content(req: Request, res: Response) {
    const query = req.query.locale;
    const requested = resolveLocale(typeof query === "string" ? query : req.cookies?.crispy_locale);
    // Cache-Control and Vary: Cookie are set in index.ts for this path and
    // for /api/store/homepage. Setting them again here overwrote the shorter
    // cookie-bound max-age.
    sendSuccess(res, await getPublicCmsPage((req.params.page as string | undefined) ?? "home", requested));
  },
};
