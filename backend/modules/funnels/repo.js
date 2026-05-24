import { prisma } from "../../db/prisma.js";

/**
 * Funnel DB Repo (SSoT = Postgres)
 * Notes:
 * - Funnel has versions; latest version holds definition.
 * - Publication state is in FunnelPublication row.
 */

export async function createFunnel({ ownerId, name, title, slug, definition }) {
  return prisma.funnel.create({
    data: {
      ownerId,
      name,
      title: title ?? name,
      slug,
      status: "DRAFT",
      versions: {
        create: { version: 1, definition: definition ?? { nodes: [], edges: [], meta: {} } },
      },
      publication: { create: {} },
    },
    include: { versions: { orderBy: { version: "desc" }, take: 1 }, publication: true },
  });
}

export async function listFunnels({ ownerId }) {
  return prisma.funnel.findMany({
    where: { ownerId },
    orderBy: { updatedAt: "desc" },
    include: { versions: { orderBy: { version: "desc" }, take: 1 }, publication: true },
  });
}

export async function getFunnelById({ id }) {
  return prisma.funnel.findUnique({
    where: { id },
    include: { versions: { orderBy: { version: "desc" }, take: 1 }, publication: true },
  });
}

export async function updateFunnelDefinition({ id, ownerId, patch }) {
  // create new version (immutable history)
  const cur = await prisma.funnel.findUnique({
    where: { id },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });
  if (!cur) return null;
  if (cur.ownerId !== ownerId) return "__FORBIDDEN__";

  const latest = cur.versions[0];
  const nextVersion = (latest?.version ?? 0) + 1;
  const nextDef = {
    ...(latest?.definition ?? {}),
    ...(patch ?? {}),
  };

  return prisma.funnel.update({
    where: { id },
    data: {
      versions: { create: { version: nextVersion, definition: nextDef } },
    },
    include: { versions: { orderBy: { version: "desc" }, take: 1 }, publication: true },
  });
}

export async function publishFunnel({ id, ownerId }) {
  const cur = await getFunnelById({ id });
  if (!cur) return null;
  if (cur.ownerId !== ownerId) return "__FORBIDDEN__";

  const latestVersionId = cur.versions[0]?.id ?? null;

  return prisma.funnel.update({
    where: { id },
    data: {
      status: "PUBLISHED",
      publication: {
        upsert: {
          create: { publishedVersionId: latestVersionId, publishedAt: new Date(), unpublishedAt: null },
          update: { publishedVersionId: latestVersionId, publishedAt: new Date(), unpublishedAt: null },
        },
      },
    },
    include: { versions: { orderBy: { version: "desc" }, take: 1 }, publication: true },
  });
}

export async function unpublishFunnel({ id, ownerId }) {
  const cur = await getFunnelById({ id });
  if (!cur) return null;
  if (cur.ownerId !== ownerId) return "__FORBIDDEN__";

  return prisma.funnel.update({
    where: { id },
    data: {
      status: "DRAFT",
      publication: {
        upsert: {
          create: { publishedVersionId: cur.versions[0]?.id ?? null, publishedAt: cur.publication?.publishedAt ?? null, unpublishedAt: new Date() },
          update: { unpublishedAt: new Date() },
        },
      },
    },
    include: { versions: { orderBy: { version: "desc" }, take: 1 }, publication: true },
  });
}
