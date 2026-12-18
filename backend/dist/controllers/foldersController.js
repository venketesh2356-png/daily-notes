import prisma from "../db.js";
export const getFolders = async (req, res) => {
    const folders = await prisma.folder.findMany({
        where: { userId: req.userId },
        include: {
            _count: {
                select: {
                    notes: {
                        where: {
                            isTrashed: false,
                            isArchived: false,
                        },
                    },
                },
            },
        },
        orderBy: [{ position: "asc" }, { name: "asc" }],
    });
    const formatted = folders.map((folder) => ({
        id: folder.id,
        name: folder.name,
        icon: folder.icon,
        color: folder.color,
        position: folder.position,
        userId: folder.userId,
        createdAt: folder.createdAt,
        updatedAt: folder.updatedAt,
        noteCount: folder._count.notes,
    }));
    res.json(formatted);
};
export const createFolder = async (req, res) => {
    const { name, icon, color, position } = req.body;
    const folder = await prisma.folder.create({
        data: {
            name,
            icon,
            color,
            position,
            userId: req.userId,
        },
    });
    res.status(201).json({ ...folder, noteCount: 0 });
};
export const updateFolder = async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
        return res.status(400).json({ error: "Invalid folder ID" });
    }
    const existing = await prisma.folder.findFirst({
        where: { id, userId: req.userId },
    });
    if (!existing) {
        return res.status(404).json({ error: "Folder not found" });
    }
    const { name, icon, color, position } = req.body;
    const updateData = {};
    if (name !== undefined)
        updateData.name = name;
    if (icon !== undefined)
        updateData.icon = icon;
    if (color !== undefined)
        updateData.color = color;
    if (position !== undefined)
        updateData.position = position;
    const folder = await prisma.folder.update({
        where: { id },
        data: updateData,
        include: {
            _count: {
                select: {
                    notes: {
                        where: { isTrashed: false, isArchived: false },
                    },
                },
            },
        },
    });
    res.json({
        id: folder.id,
        name: folder.name,
        icon: folder.icon,
        color: folder.color,
        position: folder.position,
        userId: folder.userId,
        createdAt: folder.createdAt,
        updatedAt: folder.updatedAt,
        noteCount: folder._count.notes,
    });
};
export const deleteFolder = async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
        return res.status(400).json({ error: "Invalid folder ID" });
    }
    const existing = await prisma.folder.findFirst({
        where: { id, userId: req.userId },
    });
    if (!existing) {
        return res.status(404).json({ error: "Folder not found" });
    }
    await prisma.folder.delete({
        where: { id },
    });
    res.status(204).send();
};
