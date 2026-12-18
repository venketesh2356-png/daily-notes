import { Router } from "express";
import {
  getNoteStats,
  getNotes,
  getNotesForToday,
  getNoteById,
  createNote,
  updateNote,
  duplicateNote,
  trashNote,
  restoreNote,
  emptyTrash,
  deleteNote,
} from "../controllers/notesController.js";
import {
  validateBody,
  createNoteSchema,
  updateNoteSchema,
} from "../middleware/validate.js";
import { authMiddleware } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

const router = Router();

router.use(authMiddleware);

router.get("/stats", asyncHandler(getNoteStats));
router.get("/today", asyncHandler(getNotesForToday));
router.delete("/trash", asyncHandler(emptyTrash));

router.get("/", asyncHandler(getNotes));
router.get("/:id", asyncHandler(getNoteById));
router.post("/", validateBody(createNoteSchema), asyncHandler(createNote));
router.patch("/:id", validateBody(updateNoteSchema), asyncHandler(updateNote));
router.post("/:id/duplicate", asyncHandler(duplicateNote));
router.post("/:id/trash", asyncHandler(trashNote));
router.post("/:id/restore", asyncHandler(restoreNote));
router.delete("/:id", asyncHandler(deleteNote));

export default router;
