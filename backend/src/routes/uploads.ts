import { Router } from "express";
import { getUploadStatus, presignUpload } from "../controllers/uploadsController.js";
import { authMiddleware } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

const router = Router();

router.use(authMiddleware);

router.get("/status", asyncHandler(getUploadStatus));
router.post("/presign", asyncHandler(presignUpload));

export default router;
