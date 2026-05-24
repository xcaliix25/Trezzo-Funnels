import crypto from "crypto";
import * as repo from "./repo.js";

function slugify(s) {
  return String(s || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 80) || "untitled";
}

export async function create({ ownerId, name, title, definition }) {
  const base = slugify(name);
  const suffix = crypto.randomBytes(3).toString("hex");
  const slug = `${base}-${suffix}`;
  return repo.createFunnel({ ownerId, name, title, slug, definition });
}

export async function list({ ownerId }) {
  return repo.listFunnels({ ownerId });
}

export async function get({ id }) {
  return repo.getFunnelById({ id });
}

export async function update({ id, ownerId, patch }) {
  return repo.updateFunnelDefinition({ id, ownerId, patch });
}

export async function publish({ id, ownerId }) {
  return repo.publishFunnel({ id, ownerId });
}

export async function unpublish({ id, ownerId }) {
  return repo.unpublishFunnel({ id, ownerId });
}
