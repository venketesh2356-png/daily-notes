import "dotenv/config";
import express from "express";
import cors from "cors";
import notesRouter from "./routes/notes.js";
import foldersRouter from "./routes/folders.js";
import tagsRouter from "./routes/tags.js";
import remindersRouter from "./routes/reminders.js";
import authRouter from "./routes/auth.js";
import uploadsRouter from "./routes/uploads.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { securityHeaders } from "./middleware/security.js";
import { createRateLimiter } from "./middleware/rateLimit.js";
import prisma from "./db.js";
import cron from "node-cron";
import { execSync } from "child_process";
const app = express();
const PORT = process.env.PORT || 3001;
app.set("trust proxy", 1);
app.disable("x-powered-by");
const runMigrations = async () => {
    try {
        console.log("Running database migrations...");
        execSync("npx prisma migrate deploy", { stdio: "inherit" });
        console.log("Migrations completed successfully!");
    }
    catch (error) {
        console.error("Migration error:", error);
    }
};
const defaultOrigins = [
    "http://localhost:5173",
    "http://localhost:4173",
    "http://localhost",
    "https://localhost",
    "capacitor://localhost",
    "https://deluxe-phoenix-85394d.netlify.app",
];
const extraOrigins = (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
const allowedOrigins = Array.from(new Set([...defaultOrigins, ...extraOrigins]));
app.use(securityHeaders);
app.use(cors({
    origin: allowedOrigins,
    credentials: true,
}));
app.use(express.json({ limit: "2mb" }));
const apiRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 300,
    message: "Too many requests. Please slow down and try again shortly.",
});
app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
});
app.use("/api", apiRateLimiter);
app.use("/api/auth", authRouter);
app.use("/api/notes", notesRouter);
app.use("/api/folders", foldersRouter);
app.use("/api/tags", tagsRouter);
app.use("/api/reminders", remindersRouter);
app.use("/api/uploads", uploadsRouter);
app.use(errorHandler);
const maintenanceJob = cron.schedule("* * * * *", async () => {
    try {
        const now = new Date();
        const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        await prisma.reminder.updateMany({
            where: {
                remindAt: {
                    lt: oneWeekAgo,
                },
                fired: false,
            },
            data: {
                fired: true,
            },
        });
        await prisma.note.deleteMany({
            where: {
                isTrashed: true,
                trashedAt: {
                    lt: thirtyDaysAgo,
                },
            },
        });
    }
    catch (err) {
        console.error("Cron job error:", err);
    }
});
const startServer = async () => {
    await runMigrations();
    const server = app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
    process.on("SIGINT", () => {
        maintenanceJob.stop();
        server.close(() => {
            prisma.$disconnect();
            process.exit(0);
        });
    });
};
startServer().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
});
