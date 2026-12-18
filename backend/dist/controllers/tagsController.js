import prisma from "../db.js";
export const getTags = async (req, res) => {
    const tags = await prisma.tag.findMany({
        where: { userId: req.userId },
        include: {
            _count: {
                select: {
                    notes: {
                        where: {
                            note: {
                                isTrashed: false,
                            },
                        },
                    },
                },
            },
        },
        orderBy: { name: "asc" },
    });
    const tagsWithCount = tags.map((tag) => ({
        id: tag.id,
        name: tag.name,
        color: tag.color,
        userId: tag.userId,
        noteCount: tag._count.notes,
    }));
    res.json(tagsWithCount);
};
export const createTag = async (req, res) => {
    const { name, color } = req.body;
    const tag = await prisma.tag.create({
        data: {
            name,
            color,
            userId: req.userId,
        },
    });
    res.status(201).json({ ...tag, noteCount: 0 });
};
export const updateTag = async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
        return res.status(400).json({ error: "Invalid tag ID" });
    }
    const existing = await prisma.tag.findFirst({
        where: { id, userId: req.userId },
    });
    if (!existing) {
        return res.status(404).json({ error: "Tag not found" });
    }
    const { name, color } = req.body;
    const updateData = {};
    if (name !== undefined)
        updateData.name = name;
    if (color !== undefined)
        updateData.color = color;
    const tag = await prisma.tag.update({
        where: { id },
        data: updateData,
        include: {
            _count: {
                select: {
                    notes: {
                        where: {
                            note: { isTrashed: false },
                        },
                    },
                },
            },
        },
    });
    res.json({
        id: tag.id,
        name: tag.name,
        color: tag.color,
        userId: tag.userId,
        noteCount: tag._count.notes,
    });
};
export const deleteTag = async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
        return res.status(400).json({ error: "Invalid tag ID" });
    }
    const existing = await prisma.tag.findFirst({
        where: { id, userId: req.userId },
    });
    if (!existing) {
        return res.status(404).json({ error: "Tag not found" });
    }
    await prisma.tag.delete({
        where: { id },
    });
    res.status(204).send();
};
