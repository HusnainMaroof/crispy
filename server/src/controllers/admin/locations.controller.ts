import type { Request, Response } from "express";
import { getLocations, createLocation, updateLocation, reorderLocations } from "../../services/admin.service.js";
import { getLocationById } from "../../services/store.service.js";
import { assertLocationAccess, getAccessibleLocationIds } from "../../services/branch-access.service.js";
import { isBranchScoped } from "../../config/admin-roles.js";
import { countStaffByLocation } from "../../services/staff.service.js";
import { ForbiddenException } from "../../utils/app-error.js";
import { getBranchMenu, upsertBranchMenuItems, getBranchDeals, upsertBranchDeals } from "../../services/branch-menu.service.js";
import { sendSuccess } from "../../utils/response.js";

function assertBranchAdmin(role: string | undefined) {
  if (role && isBranchScoped(role)) {
    throw new ForbiddenException("Only a super admin can manage branches");
  }
}

export const LocationsController = {
  async list(req: Request, res: Response) {
    const allowed = await getAccessibleLocationIds(req.admin!);
    // Orders, Menu, Team and the CMS editor load this list only for branch
    // names, and no screen shows a staff count, so the extra GROUP BY runs only
    // when a caller asks for it with ?include=staff_count.
    if (req.query.include !== "staff_count") {
      sendSuccess(res, await getLocations({ allowedIds: allowed }));
      return;
    }
    // Two independent reads, so they overlap instead of queueing.
    const [locations, counts] = await Promise.all([
      getLocations({ allowedIds: allowed }),
      countStaffByLocation(),
    ]);
    sendSuccess(res, locations.map((location) => ({ ...location, staff_count: counts.get(location.id) ?? 0 })));
  },

  async getById(req: Request, res: Response) {
    const locationId = req.params.id as string;
    await assertLocationAccess(req.admin!, locationId);
    const location = await getLocationById(locationId);
    sendSuccess(res, location);
  },

  async create(req: Request, res: Response) {
    assertBranchAdmin(req.admin?.role);
    const location = await createLocation(req.body);
    sendSuccess(res, location);
  },

  async update(req: Request, res: Response) {
    assertBranchAdmin(req.admin?.role);
    const locationId = req.params.id as string;
    const location = await updateLocation(locationId, req.body);
    sendSuccess(res, location);
  },

  async reorder(req: Request, res: Response) {
    assertBranchAdmin(req.admin?.role);
    const locations = await reorderLocations(req.body.ids as string[]);
    sendSuccess(res, locations);
  },

  async remove(req: Request, res: Response) {
    assertBranchAdmin(req.admin?.role);
    const locationId = req.params.id as string;
    const location = await updateLocation(locationId, { status: "inactive" });
    sendSuccess(res, location);
  },

  async menu(req: Request, res: Response) {
    const locationId = req.params.id as string;
    await assertLocationAccess(req.admin!, locationId);
    sendSuccess(res, await getBranchMenu(locationId));
  },

  async saveMenu(req: Request, res: Response) {
    const locationId = req.params.id as string;
    await assertLocationAccess(req.admin!, locationId);
    sendSuccess(res, await upsertBranchMenuItems(locationId, req.body.items, { replace: req.body.replace === true }));
  },

  async deals(req: Request, res: Response) {
    const locationId = req.params.id as string;
    await assertLocationAccess(req.admin!, locationId);
    sendSuccess(res, await getBranchDeals(locationId));
  },

  async saveDeals(req: Request, res: Response) {
    const locationId = req.params.id as string;
    await assertLocationAccess(req.admin!, locationId);
    sendSuccess(res, await upsertBranchDeals(locationId, req.body.deals));
  },
};
