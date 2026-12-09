import { Router } from "express";
import { requireRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { categoryOrderSchema, menuCategorySchema, menuCategoryUpdateSchema } from "../../validators/menu.schema.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { CategoriesController } from "../../controllers/admin/categories.controller.js";

const router = Router();

router.get("/", asyncHandler(CategoriesController.list));
// Before "/:id", or PUT /order would be read as a category id.
router.put("/order", requireRole("superadmin"), validate(categoryOrderSchema), asyncHandler(CategoriesController.reorder));
router.get("/:id", asyncHandler(CategoriesController.getById));
router.post("/", requireRole("superadmin"), validate(menuCategorySchema), asyncHandler(CategoriesController.create));
router.put("/:id", requireRole("superadmin"), validate(menuCategoryUpdateSchema), asyncHandler(CategoriesController.update));
router.delete("/:id", requireRole("superadmin"), asyncHandler(CategoriesController.remove));

export default router;
