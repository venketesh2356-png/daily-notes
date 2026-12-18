import { Router } from "express";
import {
  getFolders,
  createFolder,
  updateFolder,
  deleteFolder,
} from "../controllers/foldersController.js";
import {
  validateBody,
  createFolderSchema,
  updateFolderSchema,
} from "../middleware/validate.js";
import { authMiddleware } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

const router = Router();

router.use(authMiddleware);

router.get("/", asyncHandler(getFolders));
router.post("/", validateBody(createFolderSchema), asyncHandler(createFolder));
router.patch("/:id", validateBody(updateFolderSchema), asyncHandler(updateFolder));
router.delete("/:id", asyncHandler(deleteFolder));

export default router;
