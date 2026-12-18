import { z } from "zod";
export const validateBody = (schema) => {
    return (req, res, next) => {
        try {
            req.body = schema.parse(req.body);
            next();
        }
        catch (error) {
            if (error instanceof z.ZodError) {
                return res.status(400).json({
                    error: "Validation failed",
                    errors: error.errors,
                });
            }
            res.status(500).json({ error: "Validation failed" });
        }
    };
};
export const checklistItemInputSchema = z.object({
    id: z.number().int().optional(),
    text: z.string().trim().min(1).max(500),
    completed: z.boolean().optional().default(false),
    position: z.number().int().min(0).optional(),
});
export const createNoteSchema = z.object({
    title: z.string().trim().max(200).optional().default("Untitled Note"),
    content: z.string().optional().default(""),
    noteDate: z.coerce.date().optional(),
    folderId: z.number().int().nullable().optional(),
    icon: z.string().max(16).nullable().optional(),
    coverColor: z.string().max(32).nullable().optional(),
    isPinned: z.boolean().optional().default(false),
    isFavorite: z.boolean().optional().default(false),
    tagIds: z.array(z.number().int()).optional().default([]),
    checklistItems: z.array(checklistItemInputSchema).optional().default([]),
});
export const updateNoteSchema = z.object({
    title: z.string().trim().min(1).max(200).optional(),
    content: z.string().optional(),
    noteDate: z.coerce.date().optional(),
    folderId: z.number().int().nullable().optional(),
    icon: z.string().max(16).nullable().optional(),
    coverColor: z.string().max(32).nullable().optional(),
    isPinned: z.boolean().optional(),
    isFavorite: z.boolean().optional(),
    isArchived: z.boolean().optional(),
    isTrashed: z.boolean().optional(),
    tagIds: z.array(z.number().int()).optional(),
    checklistItems: z.array(checklistItemInputSchema).optional(),
});
export const createFolderSchema = z.object({
    name: z.string().trim().min(1).max(60),
    icon: z.string().trim().min(1).max(16).optional().default("📁"),
    color: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .optional()
        .default("#6366f1"),
    position: z.number().int().min(0).optional().default(0),
});
export const updateFolderSchema = z.object({
    name: z.string().trim().min(1).max(60).optional(),
    icon: z.string().trim().min(1).max(16).optional(),
    color: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .optional(),
    position: z.number().int().min(0).optional(),
});
export const createTagSchema = z.object({
    name: z.string().trim().min(1).max(40),
    color: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .optional()
        .default("#6366f1"),
});
export const updateTagSchema = z.object({
    name: z.string().trim().min(1).max(40).optional(),
    color: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .optional(),
});
export const createReminderSchema = z.object({
    noteId: z.number().int(),
    remindAt: z.coerce.date(),
    message: z.string().trim().max(300).optional().default(""),
});
export const updateReminderSchema = z.object({
    remindAt: z.coerce.date().optional(),
    message: z.string().trim().max(300).optional(),
    fired: z.boolean().optional(),
});
