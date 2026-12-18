import { Router } from "express";
import {
  getTags,
  createTag,
  updateTag,
  deleteTag,
} from "../controllers/tagsController.js";
import {
  validateBody,
  createTagSchema,
  updateTagSchema,
} from "../middleware/validate.js";
import { authMiddleware } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

const router = Router();

router.use(authMiddleware);

router.get("/", asyncHandler(getTags));
router.post("/", validateBody(createTagSchema), asyncHandler(createTag));
router.patch("/:id", validateBody(updateTagSchema), asyncHandler(updateTag));
router.delete("/:id", asyncHandler(deleteTag));

export default router;
