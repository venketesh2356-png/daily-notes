import { Router } from "express";
import {
  getReminders,
  createReminder,
  updateReminder,
  deleteReminder,
  getDueReminders,
  acknowledgeReminder,
} from "../controllers/remindersController.js";
import {
  validateBody,
  createReminderSchema,
  updateReminderSchema,
} from "../middleware/validate.js";
import { authMiddleware } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

const router = Router();

router.use(authMiddleware);

router.get("/", asyncHandler(getReminders));
router.get("/due", asyncHandler(getDueReminders));
router.post("/", validateBody(createReminderSchema), asyncHandler(createReminder));
router.patch("/:id", validateBody(updateReminderSchema), asyncHandler(updateReminder));
router.delete("/:id", asyncHandler(deleteReminder));
router.post("/:id/acknowledge", asyncHandler(acknowledgeReminder));

export default router;
