import prisma from "../db.js";
export const getReminders = async (req, res) => {
    const reminders = await prisma.reminder.findMany({
        where: {
            fired: false,
            note: {
                userId: req.userId,
                isTrashed: false,
            },
        },
        include: {
            note: {
                select: {
                    id: true,
                    title: true,
                    icon: true,
                },
            },
        },
        orderBy: { remindAt: "asc" },
    });
    res.json(reminders);
};
export const createReminder = async (req, res) => {
    const { noteId, remindAt, message } = req.body;
    const note = await prisma.note.findFirst({
        where: { id: noteId, userId: req.userId },
    });
    if (!note) {
        return res.status(404).json({ error: "Note not found" });
    }
    const reminder = await prisma.reminder.create({
        data: {
            noteId,
            remindAt: new Date(remindAt),
            message: message || "",
        },
    });
    res.status(201).json(reminder);
};
export const updateReminder = async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
        return res.status(400).json({ error: "Invalid reminder ID" });
    }
    const existing = await prisma.reminder.findFirst({
        where: {
            id,
            note: { userId: req.userId },
        },
    });
    if (!existing) {
        return res.status(404).json({ error: "Reminder not found" });
    }
    const { remindAt, message, fired } = req.body;
    const updateData = {};
    if (remindAt !== undefined)
        updateData.remindAt = new Date(remindAt);
    if (message !== undefined)
        updateData.message = message;
    if (fired !== undefined)
        updateData.fired = fired;
    const reminder = await prisma.reminder.update({
        where: { id },
        data: updateData,
    });
    res.json(reminder);
};
export const deleteReminder = async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
        return res.status(400).json({ error: "Invalid reminder ID" });
    }
    const existing = await prisma.reminder.findFirst({
        where: {
            id,
            note: { userId: req.userId },
        },
    });
    if (!existing) {
        return res.status(404).json({ error: "Reminder not found" });
    }
    await prisma.reminder.delete({
        where: { id },
    });
    res.status(204).send();
};
export const getDueReminders = async (req, res) => {
    const now = new Date();
    const reminders = await prisma.reminder.findMany({
        where: {
            remindAt: {
                lte: now,
            },
            fired: false,
            note: {
                userId: req.userId,
                isTrashed: false,
            },
        },
        include: {
            note: {
                select: {
                    id: true,
                    title: true,
                    icon: true,
                },
            },
        },
        orderBy: { remindAt: "asc" },
    });
    res.json(reminders);
};
export const acknowledgeReminder = async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
        return res.status(400).json({ error: "Invalid reminder ID" });
    }
    const existing = await prisma.reminder.findFirst({
        where: {
            id,
            note: { userId: req.userId },
        },
    });
    if (!existing) {
        return res.status(404).json({ error: "Reminder not found" });
    }
    const reminder = await prisma.reminder.update({
        where: { id },
        data: {
            fired: true,
        },
    });
    res.json(reminder);
};
