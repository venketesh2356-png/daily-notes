import bcryptjs from "bcryptjs";
import jwt from "jsonwebtoken";
import prisma from "../db.js";
import { z } from "zod";
const registerSchema = z.object({
    email: z.string().trim().email("Please enter a valid email address").toLowerCase(),
    password: z.string().min(6, "Password must be at least 6 characters"),
});
const loginSchema = z.object({
    email: z.string().trim().min(1).toLowerCase(),
    password: z.string().min(1),
});
const changePasswordSchema = z.object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z.string().min(6, "New password must be at least 6 characters"),
});
const deleteAccountSchema = z.object({
    password: z.string().min(1, "Password confirmation is required"),
});
const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key-change-in-production";
export const register = async (req, res) => {
    try {
        const { email, password } = registerSchema.parse(req.body);
        const existingUser = await prisma.user.findUnique({
            where: { email },
        });
        if (existingUser) {
            return res.status(409).json({ error: "Email already registered" });
        }
        const hashedPassword = await bcryptjs.hash(password, 10);
        const user = await prisma.user.create({
            data: {
                email,
                password: hashedPassword,
            },
        });
        const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, {
            expiresIn: "7d",
        });
        res.status(201).json({
            user: { id: user.id, email: user.email },
            token,
        });
    }
    catch (error) {
        console.error("Registration error:", error);
        if (error instanceof z.ZodError) {
            return res.status(400).json({
                error: error.errors[0]?.message || "Invalid registration details",
                errors: error.errors,
            });
        }
        res.status(500).json({ error: error instanceof Error ? error.message : "Registration failed" });
    }
};
export const login = async (req, res) => {
    try {
        const { email, password } = loginSchema.parse(req.body);
        const user = await prisma.user.findUnique({
            where: { email },
        });
        if (!user) {
            return res.status(401).json({ error: "Invalid email or password" });
        }
        const isPasswordValid = await bcryptjs.compare(password, user.password);
        if (!isPasswordValid) {
            return res.status(401).json({ error: "Invalid email or password" });
        }
        const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, {
            expiresIn: "7d",
        });
        res.json({
            user: { id: user.id, email: user.email },
            token,
        });
    }
    catch (error) {
        console.error("Login error:", error);
        if (error instanceof z.ZodError) {
            return res.status(400).json({
                error: error.errors[0]?.message || "Invalid credentials",
                errors: error.errors,
            });
        }
        res.status(500).json({ error: error instanceof Error ? error.message : "Login failed" });
    }
};
export const verify = async (req, res) => {
    const user = await prisma.user.findUnique({
        where: { id: req.userId },
        select: { id: true, email: true, createdAt: true },
    });
    if (!user) {
        return res.status(401).json({ error: "User not found" });
    }
    res.json({
        authenticated: true,
        userId: user.id,
        user,
    });
};
export const changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
        const user = await prisma.user.findUnique({
            where: { id: req.userId },
        });
        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }
        const isPasswordValid = await bcryptjs.compare(currentPassword, user.password);
        if (!isPasswordValid) {
            return res.status(401).json({ error: "Current password is incorrect" });
        }
        const hashedPassword = await bcryptjs.hash(newPassword, 10);
        await prisma.user.update({
            where: { id: user.id },
            data: { password: hashedPassword },
        });
        res.json({ updated: true });
    }
    catch (error) {
        if (error instanceof z.ZodError) {
            return res.status(400).json({
                error: error.errors[0]?.message || "Invalid password input",
                errors: error.errors,
            });
        }
        throw error;
    }
};
export const deleteAccount = async (req, res) => {
    try {
        const { password } = deleteAccountSchema.parse(req.body);
        const user = await prisma.user.findUnique({
            where: { id: req.userId },
        });
        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }
        const isPasswordValid = await bcryptjs.compare(password, user.password);
        if (!isPasswordValid) {
            return res.status(401).json({ error: "Incorrect password" });
        }
        await prisma.user.delete({
            where: { id: user.id },
        });
        res.json({ deleted: true });
    }
    catch (error) {
        if (error instanceof z.ZodError) {
            return res.status(400).json({
                error: error.errors[0]?.message || "Password confirmation required",
                errors: error.errors,
            });
        }
        throw error;
    }
};
export const exportAllData = async (req, res) => {
    const userId = req.userId;
    const [user, folders, tags, notes] = await Promise.all([
        prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, createdAt: true },
        }),
        prisma.folder.findMany({
            where: { userId },
            orderBy: [{ position: "asc" }, { name: "asc" }],
        }),
        prisma.tag.findMany({
            where: { userId },
            orderBy: { name: "asc" },
        }),
        prisma.note.findMany({
            where: { userId },
            include: {
                tags: { include: { tag: true } },
                checklistItems: { orderBy: { position: "asc" } },
                reminders: { orderBy: { remindAt: "asc" } },
            },
            orderBy: { updatedAt: "desc" },
        }),
    ]);
    if (!user) {
        return res.status(404).json({ error: "User not found" });
    }
    res.json({
        exportedAt: new Date().toISOString(),
        version: "1.0",
        user,
        folders,
        tags,
        notes,
    });
};
