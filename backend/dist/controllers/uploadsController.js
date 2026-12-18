import crypto from "node:crypto";
import { z } from "zod";
import { createPresignedPutUrl, isR2Configured } from "../utils/r2Signer.js";
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "application/pdf",
];
const presignSchema = z.object({
    filename: z.string().trim().min(1).max(160),
    contentType: z.enum(ALLOWED_MIME_TYPES, {
        errorMap: () => ({
            message: `Unsupported file type. Allowed: ${ALLOWED_MIME_TYPES.join(", ")}`,
        }),
    }),
    sizeBytes: z
        .number()
        .int()
        .positive()
        .max(MAX_FILE_SIZE_BYTES, "File size exceeds 10 MB limit"),
});
function sanitizeFilename(name) {
    return (name
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 80) || "attachment");
}
export const getUploadStatus = async (_req, res) => {
    res.json({
        configured: isR2Configured(),
        maxSizeBytes: MAX_FILE_SIZE_BYTES,
        allowedTypes: ALLOWED_MIME_TYPES,
    });
};
export const presignUpload = async (req, res) => {
    if (!isR2Configured()) {
        return res.status(503).json({
            error: "Cloud storage (Cloudflare R2) is not configured on the server yet.",
        });
    }
    try {
        const { filename, contentType } = presignSchema.parse(req.body);
        const safeName = sanitizeFilename(filename);
        const suffix = crypto.randomBytes(6).toString("hex");
        const key = `users/${req.userId}/${Date.now()}-${suffix}-${safeName}`;
        const presigned = createPresignedPutUrl({
            key,
            contentType,
            expiresIn: 300,
        });
        res.json(presigned);
    }
    catch (error) {
        if (error instanceof z.ZodError) {
            return res.status(400).json({
                error: error.errors[0]?.message || "Invalid upload request",
                errors: error.errors,
            });
        }
        throw error;
    }
};
