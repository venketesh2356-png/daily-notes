import prisma from "../db.js";
const noteInclude = {
    folder: true,
    tags: {
        include: {
            tag: true,
        },
    },
    reminders: {
        orderBy: { remindAt: "asc" },
    },
    checklistItems: {
        orderBy: { position: "asc" },
    },
};
function getDayBounds(date = new Date()) {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return { start, end };
}
function parseDateBounds(dateStr) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    if (match) {
        const year = parseInt(match[1], 10);
        const month = parseInt(match[2], 10) - 1;
        const day = parseInt(match[3], 10);
        const start = new Date(year, month, day, 0, 0, 0, 0);
        const end = new Date(year, month, day + 1, 0, 0, 0, 0);
        return { start, end };
    }
    const parsed = new Date(dateStr);
    if (Number.isNaN(parsed.getTime()))
        return null;
    return getDayBounds(parsed);
}
function parseMonthBounds(monthStr) {
    const match = /^(\d{4})-(\d{2})$/.exec(monthStr);
    if (!match)
        return null;
    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10) - 1;
    const start = new Date(year, month, 1, 0, 0, 0, 0);
    const end = new Date(year, month + 1, 1, 0, 0, 0, 0);
    return { start, end };
}
export const getNoteStats = async (req, res) => {
    const userId = req.userId;
    const { start: todayStart, end: todayEnd } = getDayBounds();
    const [all, today, favorites, archived, trash, unfiled] = await Promise.all([
        prisma.note.count({
            where: { userId, isTrashed: false, isArchived: false },
        }),
        prisma.note.count({
            where: {
                userId,
                isTrashed: false,
                isArchived: false,
                noteDate: { gte: todayStart, lt: todayEnd },
            },
        }),
        prisma.note.count({
            where: { userId, isTrashed: false, isArchived: false, isFavorite: true },
        }),
        prisma.note.count({
            where: { userId, isTrashed: false, isArchived: true },
        }),
        prisma.note.count({
            where: { userId, isTrashed: true },
        }),
        prisma.note.count({
            where: { userId, isTrashed: false, isArchived: false, folderId: null },
        }),
    ]);
    res.json({ all, today, favorites, archived, trash, unfiled });
};
export const getNotes = async (req, res) => {
    const { view = "all", search, tagId, folderId, date, month, sort = "updated", page = "1", limit = "100", } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 100));
    const skip = (pageNum - 1) * limitNum;
    const whereClause = {
        userId: req.userId,
    };
    if (view === "trash") {
        whereClause.isTrashed = true;
    }
    else if (view === "archived") {
        whereClause.isTrashed = false;
        whereClause.isArchived = true;
    }
    else {
        whereClause.isTrashed = false;
        whereClause.isArchived = false;
        if (view === "favorites") {
            whereClause.isFavorite = true;
        }
        else if (view === "today") {
            const { start, end } = getDayBounds();
            whereClause.noteDate = { gte: start, lt: end };
        }
    }
    if (folderId === "unfiled") {
        whereClause.folderId = null;
    }
    else if (folderId) {
        const parsedFolderId = parseInt(folderId, 10);
        if (!Number.isNaN(parsedFolderId)) {
            whereClause.folderId = parsedFolderId;
        }
    }
    if (tagId) {
        const parsedTagId = parseInt(tagId, 10);
        if (!Number.isNaN(parsedTagId)) {
            whereClause.tags = {
                some: {
                    tagId: parsedTagId,
                },
            };
        }
    }
    if (date) {
        const bounds = parseDateBounds(date);
        if (bounds) {
            whereClause.noteDate = { gte: bounds.start, lt: bounds.end };
        }
    }
    else if (month) {
        const bounds = parseMonthBounds(month);
        if (bounds) {
            whereClause.noteDate = { gte: bounds.start, lt: bounds.end };
        }
    }
    if (search && search.trim()) {
        const q = search.trim();
        whereClause.OR = [
            { title: { contains: q, mode: "insensitive" } },
            { content: { contains: q, mode: "insensitive" } },
            {
                checklistItems: {
                    some: {
                        text: { contains: q, mode: "insensitive" },
                    },
                },
            },
        ];
    }
    const orderBy = [];
    if (view !== "trash") {
        orderBy.push({ isPinned: "desc" });
    }
    switch (sort) {
        case "created":
            orderBy.push({ createdAt: "desc" });
            break;
        case "noteDate":
            orderBy.push({ noteDate: "desc" });
            break;
        case "title":
            orderBy.push({ title: "asc" });
            break;
        case "updated":
        default:
            orderBy.push({ updatedAt: "desc" });
            break;
    }
    const notes = await prisma.note.findMany({
        where: whereClause,
        include: noteInclude,
        orderBy,
        skip,
        take: limitNum,
    });
    res.json(notes);
};
export const getNotesForToday = async (req, res) => {
    const { start, end } = getDayBounds();
    const notes = await prisma.note.findMany({
        where: {
            userId: req.userId,
            isTrashed: false,
            isArchived: false,
            noteDate: {
                gte: start,
                lt: end,
            },
        },
        include: noteInclude,
        orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
    });
    res.json(notes);
};
export const getNoteById = async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
        return res.status(400).json({ error: "Invalid note ID" });
    }
    const note = await prisma.note.findUnique({
        where: { id },
        include: noteInclude,
    });
    if (!note || note.userId !== req.userId) {
        return res.status(404).json({ error: "Note not found" });
    }
    res.json(note);
};
export const createNote = async (req, res) => {
    const { title, content, noteDate, folderId, icon, coverColor, isPinned, isFavorite, tagIds, checklistItems, } = req.body;
    const userId = req.userId;
    if (folderId !== undefined && folderId !== null) {
        const folder = await prisma.folder.findFirst({
            where: { id: folderId, userId },
        });
        if (!folder) {
            return res.status(404).json({ error: "Folder not found" });
        }
    }
    let validTagIds = [];
    if (Array.isArray(tagIds) && tagIds.length > 0) {
        const tags = await prisma.tag.findMany({
            where: { id: { in: tagIds }, userId },
            select: { id: true },
        });
        validTagIds = tags.map((t) => t.id);
    }
    const note = await prisma.note.create({
        data: {
            title: title || "Untitled Note",
            content: content ?? "",
            noteDate: noteDate ? new Date(noteDate) : new Date(),
            userId,
            folderId: folderId ?? null,
            icon: icon ?? null,
            coverColor: coverColor ?? null,
            isPinned: Boolean(isPinned),
            isFavorite: Boolean(isFavorite),
            tags: {
                create: validTagIds.map((tagId) => ({ tagId })),
            },
            checklistItems: {
                create: (checklistItems || []).map((item, index) => ({
                    text: item.text,
                    completed: Boolean(item.completed),
                    position: index,
                })),
            },
        },
        include: noteInclude,
    });
    res.status(201).json(note);
};
export const updateNote = async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
        return res.status(400).json({ error: "Invalid note ID" });
    }
    const userId = req.userId;
    const existingNote = await prisma.note.findUnique({
        where: { id },
    });
    if (!existingNote || existingNote.userId !== userId) {
        return res.status(404).json({ error: "Note not found" });
    }
    const { title, content, noteDate, folderId, icon, coverColor, isPinned, isFavorite, isArchived, isTrashed, tagIds, checklistItems, } = req.body;
    if (folderId !== undefined && folderId !== null) {
        const folder = await prisma.folder.findFirst({
            where: { id: folderId, userId },
        });
        if (!folder) {
            return res.status(404).json({ error: "Folder not found" });
        }
    }
    const updateData = {};
    if (title !== undefined)
        updateData.title = title;
    if (content !== undefined)
        updateData.content = content;
    if (noteDate !== undefined)
        updateData.noteDate = new Date(noteDate);
    if (folderId !== undefined)
        updateData.folderId = folderId;
    if (icon !== undefined)
        updateData.icon = icon;
    if (coverColor !== undefined)
        updateData.coverColor = coverColor;
    if (isPinned !== undefined)
        updateData.isPinned = isPinned;
    if (isFavorite !== undefined)
        updateData.isFavorite = isFavorite;
    if (isArchived !== undefined) {
        updateData.isArchived = isArchived;
        if (isArchived) {
            updateData.isPinned = false;
        }
    }
    if (isTrashed !== undefined) {
        updateData.isTrashed = isTrashed;
        updateData.trashedAt = isTrashed ? new Date() : null;
        if (isTrashed) {
            updateData.isPinned = false;
        }
    }
    if (tagIds !== undefined) {
        const validTags = tagIds.length > 0
            ? await prisma.tag.findMany({
                where: { id: { in: tagIds }, userId },
                select: { id: true },
            })
            : [];
        updateData.tags = {
            deleteMany: {},
            create: validTags.map((t) => ({ tagId: t.id })),
        };
    }
    if (checklistItems !== undefined) {
        updateData.checklistItems = {
            deleteMany: {},
            create: checklistItems.map((item, index) => ({
                text: item.text,
                completed: Boolean(item.completed),
                position: index,
            })),
        };
    }
    const note = await prisma.note.update({
        where: { id },
        data: updateData,
        include: noteInclude,
    });
    res.json(note);
};
export const duplicateNote = async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
        return res.status(400).json({ error: "Invalid note ID" });
    }
    const source = await prisma.note.findUnique({
        where: { id },
        include: {
            tags: true,
            checklistItems: { orderBy: { position: "asc" } },
        },
    });
    if (!source || source.userId !== req.userId) {
        return res.status(404).json({ error: "Note not found" });
    }
    const duplicate = await prisma.note.create({
        data: {
            title: `${source.title} (Copy)`,
            content: source.content,
            noteDate: source.noteDate,
            userId: source.userId,
            folderId: source.folderId,
            icon: source.icon,
            coverColor: source.coverColor,
            isPinned: false,
            isFavorite: source.isFavorite,
            tags: {
                create: source.tags.map((t) => ({ tagId: t.tagId })),
            },
            checklistItems: {
                create: source.checklistItems.map((item, idx) => ({
                    text: item.text,
                    completed: item.completed,
                    position: idx,
                })),
            },
        },
        include: noteInclude,
    });
    res.status(201).json(duplicate);
};
export const trashNote = async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
        return res.status(400).json({ error: "Invalid note ID" });
    }
    const existing = await prisma.note.findUnique({ where: { id } });
    if (!existing || existing.userId !== req.userId) {
        return res.status(404).json({ error: "Note not found" });
    }
    const note = await prisma.note.update({
        where: { id },
        data: {
            isTrashed: true,
            trashedAt: new Date(),
            isPinned: false,
        },
        include: noteInclude,
    });
    res.json(note);
};
export const restoreNote = async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
        return res.status(400).json({ error: "Invalid note ID" });
    }
    const existing = await prisma.note.findUnique({ where: { id } });
    if (!existing || existing.userId !== req.userId) {
        return res.status(404).json({ error: "Note not found" });
    }
    const note = await prisma.note.update({
        where: { id },
        data: {
            isTrashed: false,
            trashedAt: null,
        },
        include: noteInclude,
    });
    res.json(note);
};
export const emptyTrash = async (req, res) => {
    const result = await prisma.note.deleteMany({
        where: {
            userId: req.userId,
            isTrashed: true,
        },
    });
    res.json({ deletedCount: result.count });
};
export const deleteNote = async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
        return res.status(400).json({ error: "Invalid note ID" });
    }
    const note = await prisma.note.findUnique({
        where: { id },
    });
    if (!note || note.userId !== req.userId) {
        return res.status(404).json({ error: "Note not found" });
    }
    await prisma.note.delete({
        where: { id },
    });
    res.status(204).send();
};
