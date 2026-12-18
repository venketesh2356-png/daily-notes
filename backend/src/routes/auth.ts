import { Router } from "express";
import {
  register,
  login,
  verify,
  changePassword,
  deleteAccount,
  exportAllData,
} from "../controllers/authController.js";
import { authMiddleware } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { createRateLimiter } from "../middleware/rateLimit.js";

const router = Router();

const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: "Too many authentication attempts. Please try again in 15 minutes.",
});

router.post("/register", authRateLimiter, asyncHandler(register));
router.post("/login", authRateLimiter, asyncHandler(login));
router.get("/verify", authMiddleware, asyncHandler(verify));
router.patch("/password", authMiddleware, asyncHandler(changePassword));
router.delete("/account", authMiddleware, asyncHandler(deleteAccount));
router.get("/export", authMiddleware, asyncHandler(exportAllData));

export default router;
