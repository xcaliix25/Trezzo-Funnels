import express from "express";
import crypto from "crypto";
import fsSync from "fs";
import path from "path";
import { requireAuth } from "../middleware/authMiddleware.js";
import { requireEntitlement } from "../middleware/monetizationSSoT.js";
import { ENV } from "../env/ssotEnv.js";

/**
 * FUNNELS – SSoT split:
 * - default export: PRIVATE router (auth required) mounted on /api/funnels
 * - named export:  publicFunnelRouter (no auth) mounted on /api/public/funnels
 *
 * Prisma-backed persistence:
 * - Funnel (owner via prisma User.email)
 * - FunnelVersion.definition = { nodes, edges, meta }
 * - FunnelPublication.publishedVersionId (+ publishedAt/unpublishedAt)
 *
 * API contract (keep stable):
 *   LIST:   { success:true, items:[...], meta:{ total:number } }
 *   DETAIL: { success:true, item:{...} }
 *   ERROR:  { success:false, error:{ code, message, ...extra } }
 */

function ok(res, payload = {}) {
  return res.json({ success: true, ...payload });
}
function fail(res, status, code, message, extra = {}) {
  return res
    .status(status)
    .json({ success: false, error: { code, message, ...extra } });
}

function getEffectivePlan(user) {
  const v =
    (user?.isAdmin === true ? "ADMIN" : null) ||
    user?.plan ||
    user?.accountType ||
    user?.account ||
    user?.role ||
    user?.type ||
    "FREE";
  const up = String(v).toUpperCase();
  if (up === "ADMIN") return "ADMIN";
  if (up === "BIZ" || up === "BUSINESS") return "BIZ";
  if (up === "PLUS" || up === "PRO") return "PLUS";
  return "FREE";
}
function isAdmin(user) {
  return getEffectivePlan(user) === "ADMIN";
}
function getUserEmail(user) {
  const e = user?.email || user?.owner || user?.username || null;
  return e ? String(e).toLowerCase() : null;
}

function creatorOverlay(req) {
  const u = req?.user || null;
  const idRaw = u?._id || u?.id || null;
  const userId = idRaw ? String(idRaw) : null;
  const email = getUserEmail(u);
  const plan = u ? getEffectivePlan(u) : null;
  const admin = u ? isAdmin(u) : false;
  return { userId, email, plan, isAdmin: admin };
}

// keep idempotency as file-based for now
const DATA_DIR = ENV.FILE_DB_DIR
  ? path.resolve(ENV.FILE_DB_DIR)
  : path.join(process.cwd(), "data");
const IDEM_FUNNELS_FILE = path.join(DATA_DIR, "funnels_idempotency.json");

function nowIso() {
  return new Date().toISOString();
}
function newId(prefix = "fn") {
  const rnd = crypto.randomBytes(6).toString("hex");
  return `${prefix}_${Date.now()}_${rnd}`;
}
function safeSlug(input) {
  const s = String(input || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s.slice(0, 80);
}
function sanitizeTitle(s) {
  const t = String(s || "").trim();
  return t.slice(0, 120);
}
function assertPlainObject(x) {
  return !!x && typeof x === "object" && !Array.isArray(x);
}
function validateUpdateBody(body) {
  const out = {};
  if (!assertPlainObject(body)) return out;

  if (typeof body.title === "string") out.title = sanitizeTitle(body.title);
  if (typeof body.name === "string") out.name = sanitizeTitle(body.name);
  if (typeof body.slug === "string") out.slug = safeSlug(body.slug);

  if (body.nodes !== undefined) {
    if (!Array.isArray(body.nodes)) throw new Error("nodes must be an array");
    out.nodes = body.nodes;
  }
  if (body.edges !== undefined) {
    if (!Array.isArray(body.edges)) throw new Error("edges must be an array");
    out.edges = body.edges;
  }
  if (body.meta !== undefined) {
    if (!assertPlainObject(body.meta))
      throw new Error("meta must be an object");
    out.meta = body.meta;
  }
  return out;
}

function _stableStringify(x) {
  if (x === null || x === undefined) return String(x);
  if (typeof x !== "object") return JSON.stringify(x);
  if (Array.isArray(x)) return "[" + x.map(_stableStringify).join(",") + "]";
  const keys = Object.keys(x).sort();
  return (
    "{" +
    keys
      .map((k) => JSON.stringify(k) + ":" + _stableStringify(x[k]))
      .join(",") +
    "}"
  );
}
function _reqUrlForIdem(req) {
  try {
    const original = req?.originalUrl;
    if (original && typeof original === "string") return original.split("?")[0];
  } catch {}
  try {
    const base =
      req?.baseUrl && typeof req.baseUrl === "string" ? req.baseUrl : "";
    const p =
      req?.path && typeof req.path === "string" ? req.path : req?.url || "";
    return String(base + p).split("?")[0];
  } catch {}
  return req?.url && typeof req.url === "string" ? req.url.split("?")[0] : "";
}
function _reqFingerprint(req) {
  const method = String(req?.method || "GET").toUpperCase();
  const url = _reqUrlForIdem(req);
  const body = req?.body ?? null;
  return crypto
    .createHash("sha256")
    .update(method + "|" + url + "|" + _stableStringify(body))
    .digest("hex");
}
function _idemNowMs() {
  return Date.now();
}
function _idemTtlMs() {
  return Math.max(1, Number(ENV.IDEMPOTENCY_TTL_HOURS || 24)) * 3600 * 1000;
}
function _idemMaxKeys() {
  return Math.max(1000, Number(ENV.IDEMPOTENCY_MAX_KEYS || 50000));
}
function _idemNormalizeStoreShape(data) {
  if (!data || typeof data !== "object") return { items: {} };
  if (data.items && typeof data.items === "object") return data;
  if (!data.items) return { items: data };
  return { items: {} };
}
function _idemReadSync() {
  try {
    if (!fsSync.existsSync(IDEM_FUNNELS_FILE)) return { items: {} };
    const raw = fsSync.readFileSync(IDEM_FUNNELS_FILE, "utf8");
    if (!raw.trim()) return { items: {} };
    return _idemNormalizeStoreShape(JSON.parse(raw));
  } catch {
    return { items: {} };
  }
}
function _idemWriteSync(obj) {
  try {
    fsSync.writeFileSync(
      IDEM_FUNNELS_FILE,
      JSON.stringify(_idemNormalizeStoreShape(obj), null, 2),
      "utf8",
    );
  } catch {}
}
function _idemPruneInMemory(store) {
  const now = _idemNowMs();
  const items = store.items || {};
  for (const [k, rec] of Object.entries(items))
    if (rec?.expiresAt && Number(rec.expiresAt) <= now) delete items[k];

  const keys = Object.keys(items);
  const max = _idemMaxKeys();
  if (keys.length <= max) return store;

  keys.sort(
    (a, b) =>
      Number(items[a]?.createdAt || 0) - Number(items[b]?.createdAt || 0),
  );
  const toDrop = keys.length - max;
  for (let i = 0; i < toDrop; i++) delete items[keys[i]];
  return store;
}
function idemReplayIfExists(req, res) {
  const key = String(
    req.get?.("Idempotency-Key") || req.headers?.["idempotency-key"] || "",
  ).trim();
  if (!key) return null;

  const fp = _reqFingerprint(req);
  const store = _idemPruneInMemory(_idemReadSync());
  const rec = store.items?.[key];
  if (!rec) return null;

  if (rec.expiresAt && Number(rec.expiresAt) <= _idemNowMs()) {
    delete store.items[key];
    _idemWriteSync(store);
    return null;
  }
  if (rec.fp && rec.fp !== fp) {
    fail(
      res,
      409,
      "IDEMPOTENCY_KEY_CONFLICT",
      "Idempotency-Key already used for a different request",
    );
    return true;
  }
  res.setHeader("x-idempotency-replayed", "1");
  res.status(Number(rec.status || 200)).json(rec.body ?? { success: true });
  return true;
}
function idemStore(req, status, body) {
  const key = String(
    req.get?.("Idempotency-Key") || req.headers?.["idempotency-key"] || "",
  ).trim();
  if (!key) return;

  const fp = _reqFingerprint(req);
  const store = _idemPruneInMemory(_idemReadSync());
  store.items = store.items || {};
  if (store.items[key]) return;

  const now = _idemNowMs();
  store.items[key] = {
    fp,
    status: Number(status || 200),
    body,
    createdAt: now,
    expiresAt: now + _idemTtlMs(),
  };
  _idemPruneInMemory(store);
  _idemWriteSync(store);
}
function idemGuard(req, res, next) {
  try {
    if (idemReplayIfExists(req, res)) return;
  } catch {}
  const _json = res.json?.bind(res);
  if (typeof _json !== "function") return next();
  let stored = false;
  res.json = (body) => {
    try {
      if (!stored) {
        stored = true;
        idemStore(req, Number(res.statusCode || 200), body);
      }
    } catch {}
    return _json(body);
  };
  return next();
}

async function getPrisma() {
  const { prisma } = await import("../db/prisma.js");
  return prisma;
}
function toDate(d, fallback = null) {
  if (!d) return fallback;
  const t = Date.parse(d);
  if (!Number.isFinite(t)) return fallback;
  return new Date(t);
}
async function ensureOwnerUserByEmail(prisma, email) {
  const e = String(email || "")
    .trim()
    .toLowerCase();
  return prisma.user.upsert({
    where: { email: e },
    create: { email: e },
    update: {},
    select: { id: true, email: true },
  });
}
async function latestVersion(prisma, funnelId) {
  return prisma.funnelVersion.findFirst({
    where: { funnelId },
    orderBy: { version: "desc" },
    select: { id: true, version: true, definition: true, createdAt: true },
  });
}

// TM_PUBLIC_FUNNELS_DETAIL_DIFFICULTY_V2
async function publicPublishedProjection(prisma, funnelId) {
  let funnel;

  // try with difficulty field
  try {
    funnel = await prisma.funnel.findUnique({
      where: { id: funnelId },
      include: { publication: true },
      select: {
        id: true,
        title: true,
        name: true,
        slug: true,
        status: true,
        updatedAt: true,
        publication: true,
        difficulty: true,
      },
    });
  } catch (e) {
    // fallback for old prisma client
    funnel = await prisma.funnel.findUnique({
      where: { id: funnelId },
      include: { publication: true },
    });
  }

  if (!funnel) return null;
  if (String(funnel.status) !== "PUBLISHED") return null;
  if (!funnel.publication?.publishedAt) return null;
  if (funnel.publication?.unpublishedAt) return null;

  const verId = funnel.publication?.publishedVersionId || null;

  const ver = verId
    ? await prisma.funnelVersion.findUnique({
        where: { id: verId },
        select: { definition: true, createdAt: true },
      })
    : await latestVersion(prisma, funnel.id);

  if (!ver) return null;

  const def = ver.definition || {};
  const nodes = Array.isArray(def.nodes) ? def.nodes : [];
  const edges = Array.isArray(def.edges) ? def.edges : [];
  const meta = def.meta && typeof def.meta === "object" ? def.meta : {};

  return {
    id: funnel.id,
    title: funnel.title || funnel.name || "Funnel",
    slug: funnel.slug || "",
    nodes,
    edges,
    meta,
    difficulty: typeof funnel.difficulty === "string"
      ? String(funnel.difficulty)
      : "NOVICE",
    updatedAt: funnel.updatedAt || null,
    publishedAt: funnel.publication.publishedAt || null,
  };
}


// ----------------------------------------------------
// Funnel Templates (Prisma)
// ----------------------------------------------------
function normalizeDifficulty(x) {
  const v = String(x || "")
    .trim()
    .toUpperCase();
  if (v === "NOVICE" || v === "MEDIUM" || v === "EXPERT") return v;
  return null;
}

async function findTemplateByIdOrSlug(prisma, idOrSlug) {
  const raw = String(idOrSlug || "").trim();
  if (!raw) return null;

  const byId = await prisma.funnelTemplate
    .findUnique({
      where: { id: raw },
      include: {
        publishedVersion: {
          select: { id: true, definition: true, createdAt: true },
        },
      },
    })
    .catch(() => null);
  if (byId) return byId;

  return prisma.funnelTemplate
    .findUnique({
      where: { slug: raw },
      include: {
        publishedVersion: {
          select: { id: true, definition: true, createdAt: true },
        },
      },
    })
    .catch(() => null);
}

function templatePublicItem(t) {
  return {
    id: t.id,
    slug: t.slug || "",
    title: t.title || "Template",
    description: t.description || null,
    difficulty: String(t.difficulty || "NOVICE"),
    tags: Array.isArray(t.tags) ? t.tags : [],
    publishedAt: t.publishedAt
      ? t.publishedAt.toISOString?.() || t.publishedAt
      : null,
    updatedAt: t.updatedAt ? t.updatedAt.toISOString?.() || t.updatedAt : null,
    createdAt: t.createdAt ? t.createdAt.toISOString?.() || t.createdAt : null,
  };
}

function templatePublicDetail(t) {
  const ver = t.publishedVersion || null;
  const def = ver?.definition || {};
  const nodes = Array.isArray(def.nodes) ? def.nodes : [];
  const edges = Array.isArray(def.edges) ? def.edges : [];
  const meta = def.meta && typeof def.meta === "object" ? def.meta : {};
  return {
    ...templatePublicItem(t),
    nodes,
    edges,
    meta,
    versionCreatedAt: ver?.createdAt
      ? ver.createdAt.toISOString?.() || ver.createdAt
      : null,
  };
}
async function ensureUniqueSlug(prisma, base, fallbackId) {
  const s = safeSlug(base);
  const exists = s
    ? await prisma.funnel.findUnique({ where: { slug: s } })
    : null;
  if (s && !exists) return s;

  const suf =
    String(fallbackId || "").slice(-6) || crypto.randomBytes(3).toString("hex");
  const a = safeSlug((s || "funnel") + "-" + suf);
  const exists2 = await prisma.funnel.findUnique({ where: { slug: a } });
  if (!exists2) return a;

  const h = crypto
    .createHash("sha1")
    .update(a + "|" + nowIso())
    .digest("hex")
    .slice(0, 8);
  return safeSlug(a + "-" + h);
}

// PUBLIC
export const publicFunnelRouter = express.Router();
if (ENV.NODE_ENV !== "production") {
  publicFunnelRouter.use((req, res, next) => {
    res.setHeader(
      "x-trezzo-funnels-router",
      "public:funnelRoutes.js:prisma:v1",
    );
    next();
  });
}
publicFunnelRouter.get("/overview", (req, res) =>
  ok(res, {
    scope: "public",
    feature: "funnels",
    ts: nowIso(),
    creator: creatorOverlay(req),
  }),
);

// ----------------------------------------------------
// PUBLIC TEMPLATES
// GET /api/public/funnels/templates?difficulty=NOVICE|MEDIUM|EXPERT&limit=50
// GET /api/public/funnels/templates/:idOrSlug
// ----------------------------------------------------
publicFunnelRouter.get("/templates", async (req, res) => {
  try {
    const prisma = await getPrisma();

    const limitRaw = Number(String(req.query.limit || "").trim() || "50");
    const limit = Number.isFinite(limitRaw)
      ? Math.max(1, Math.min(200, limitRaw))
      : 50;

    const diff = null; // TM_PUBLIC_FUNNELS_DISABLE_DIFF_FILTER_V1 (Funnel has no difficulty)
    const where = {
      isPublic: true,
      publishedAt: { not: null },
      ...(diff ? { difficulty: diff } : {}),
    };

    const [total, rows] = await Promise.all([
      prisma.funnelTemplate.count({ where }),
      prisma.funnelTemplate.findMany({
        where,
        orderBy: { publishedAt: "desc" },
        take: limit,
        select: {
          id: true,
          slug: true,
          title: true,
          description: true,
          difficulty: true,
          tags: true,
          createdAt: true,
          updatedAt: true,
          publishedAt: true,
        },
      }),
    ]);

    return ok(res, {
      items: (rows || []).map(templatePublicItem),
      meta: { total, limit, difficulty: diff || null },
      creator: creatorOverlay(req),
    });
  } catch (e) {
    if (ENV.NODE_ENV !== "production")
      console.error("[funnels][public:templates:list]", e?.stack || e);
    return fail(res, 500, "SERVER_ERROR", "Failed to list templates");
  }
});

publicFunnelRouter.get("/templates/:idOrSlug", async (req, res) => {
  try {
    const idOrSlug = String(req.params.idOrSlug || "").trim();
    if (!idOrSlug) return fail(res, 400, "BAD_REQUEST", "Missing idOrSlug");

    const prisma = await getPrisma();
    const t = await findTemplateByIdOrSlug(prisma, idOrSlug);
    if (!t) return fail(res, 404, "NOT_FOUND", "Template not found");
    if (!t.isPublic || !t.publishedAt || !t.publishedVersion)
      return fail(res, 404, "NOT_FOUND", "Template not found");

    return ok(res, {
      item: templatePublicDetail(t),
      creator: creatorOverlay(req),
    });
  } catch (e) {
    if (ENV.NODE_ENV !== "production")
      console.error("[funnels][public:templates:detail]", e?.stack || e);
    return fail(res, 500, "SERVER_ERROR", "Failed to load template");
  }
});

// PUBLIC LIST (publish-only store)
// GET /api/public/funnels?limit=50
publicFunnelRouter.get("/", async (req, res) => {
    try {
      const prisma = await getPrisma();

      const limitRaw = Number(String(req.query.limit || "").trim() || "50");
      const limit = Number.isFinite(limitRaw)
        ? Math.max(1, Math.min(200, limitRaw))
        : 50;

      // TM_PUBLIC_FUNNELS_DIFFICULTY_FILTER_V3
      const diff = normalizeDifficulty(req.query.difficulty);

      const whereBase = {
        status: "PUBLISHED",
        publication: {
          is: {
            publishedAt: { not: null },
            unpublishedAt: null,
          },
        },
      };

      const selectBase = {
        id: true,
        title: true,
        name: true,
        slug: true,
        createdAt: true,
        updatedAt: true,
        publication: { select: { publishedAt: true } },
      };

      async function runQuery(where, select) {
        const [total, rows] = await Promise.all([
          prisma.funnel.count({ where }),
          prisma.funnel.findMany({
            where,
            orderBy: { updatedAt: "desc" },
            take: limit,
            select,
          }),
        ]);
        return { total, rows };
      }

      let total = 0;
      let rows = [];

      if (diff) {
        // try with difficulty (only if model supports it)
        try {
          const out = await runQuery(
            { ...whereBase, difficulty: diff },
            { ...selectBase, difficulty: true },
          );
          total = out.total; rows = out.rows;
        } catch (e) {
          // fallback without difficulty (Prisma model may not have the field)
          const out = await runQuery(whereBase, selectBase);
          total = out.total; rows = out.rows;
        }
      } else {
        const out = await runQuery(whereBase, selectBase);
        total = out.total; rows = out.rows;
      }

      const items = (rows || []).map((x) => ({
        id: x.id,
        title: x.title || x.name || "Funnel",
        slug: x.slug || "",
        published: true,
        publishedAt: x.publication?.publishedAt
          ? x.publication.publishedAt.toISOString?.() || x.publication.publishedAt
          : null,
        createdAt: x.createdAt
          ? x.createdAt.toISOString?.() || x.createdAt
          : null,
        updatedAt: x.updatedAt
          ? x.updatedAt.toISOString?.() || x.updatedAt
          : null,
          // TM_PUBLIC_FUNNELS_DIFFICULTY_ITEM_FALLBACK_V1
          difficulty: null, // TM_PUBLIC_FUNNELS_DISABLE_DIFF_ITEM_V1
      }));

      return ok(res, {
        items,
        meta: { total, limit, difficulty: diff || null },
        creator: creatorOverlay(req),
      });
    } catch (e) {
      if (ENV.NODE_ENV !== "production")
        console.error("[funnels][public:list]", e?.stack || e);
      return fail(res, 500, "SERVER_ERROR", "Failed to list public funnels");
    }
  });

  publicFunnelRouter.get("/:id", async (req, res) => {
  try {
    const raw = String(req.params.id || "").trim();
    if (!raw) return fail(res, 400, "BAD_REQUEST", "Missing id");

    const prisma = await getPrisma();

    // Accept both ID (fn_...) and SLUG (idem-final-test)
    let id = raw;
    if (!/^fn_/.test(raw)) {
      const hit = await prisma.funnel.findUnique({
        where: { slug: raw },
        select: { id: true },
      });
      if (!hit?.id) return fail(res, 404, "NOT_FOUND", "Funnel not found");
      id = hit.id;
    }

    const pub = await publicPublishedProjection(prisma, id);
    if (!pub) return fail(res, 404, "NOT_FOUND", "Funnel not found");
    return ok(res, { item: pub, creator: creatorOverlay(req) });
  } catch (e) {
    return fail(res, 500, "SERVER_ERROR", "Failed to load funnel");
  }
});
// PRIVATE
const router = express.Router();
router.use(requireAuth);
if (ENV.NODE_ENV !== "production") {
  router.use((req, res, next) => {
    res.setHeader(
      "x-trezzo-funnels-router",
      "private:funnelRoutes.js:prisma:v1",
    );
    next();
  });
}
router.get("/overview", (req, res) =>
  ok(res, {
    scope: "private",
    feature: "funnels",
    plan: getEffectivePlan(req.user),
    ts: nowIso(),
    creator: creatorOverlay(req),
  }),
);

// ----------------------------------------------------
// PRIVATE: use template -> create new funnel from template definition
// POST /api/funnels/templates/:idOrSlug/use
// ----------------------------------------------------

// ======================================================================
// TM_ADMIN_TEMPL_CREATE_V1
// ADMIN: create+publish funnel template from an existing funnel (latest version)
// POST /api/funnels/templates/admin/from-funnel/:funnelIdOrSlug
// Body: { title?, slug?, description?, difficulty?, tags?, isPublic? }
// ======================================================================
router.post(
  "/templates/admin/from-funnel/:funnelIdOrSlug",
  async (req, res) => {
    const replay = idemReplayIfExists(req, res);
    if (replay) return;

    try {
      const prisma = await getPrisma();
      if (!isAdmin(req.user)) return fail(res, 403, "FORBIDDEN", "Admin only");

      const funnelIdOrSlug = String(req.params.funnelIdOrSlug || "").trim();
      if (!funnelIdOrSlug)
        return fail(res, 400, "BAD_REQUEST", "Missing funnelIdOrSlug");

      const body =
        req.body && typeof req.body === "object" && !Array.isArray(req.body)
          ? req.body
          : {};
      const baseTitle = sanitizeTitle(body.title || "Template");
      const desc =
        (typeof body.description === "string" ? body.description.trim() : "") ||
        null;
      const diff = normalizeDifficulty(body.difficulty) || "NOVICE";
      const tags = Array.isArray(body.tags)
        ? body.tags.filter(Boolean).map(String).slice(0, 30)
        : [];
      const isPublic =
        typeof body.isPublic === "boolean" ? body.isPublic : true;

      const fById = await prisma.funnel
        .findUnique({
          where: { id: funnelIdOrSlug },
          select: { id: true, slug: true, title: true, name: true },
        })
        .catch(() => null);

      const f =
        fById ||
        (await prisma.funnel
          .findUnique({
            where: { slug: funnelIdOrSlug },
            select: { id: true, slug: true, title: true, name: true },
          })
          .catch(() => null));

      if (!f) return fail(res, 404, "NOT_FOUND", "Funnel not found");

      const ver = await latestVersion(prisma, f.id);
      if (!ver || !ver.definition)
        return fail(
          res,
          400,
          "BAD_REQUEST",
          "Funnel has no version/definition",
        );

      async function ensureUniqueTemplateSlug(prisma, base, fallbackId) {
        const s = safeSlug(base);
        const exists = s
          ? await prisma.funnelTemplate.findUnique({ where: { slug: s } })
          : null;
        if (s && !exists) return s;

        const suf =
          String(fallbackId || "").slice(-6) ||
          crypto.randomBytes(3).toString("hex");
        const a = safeSlug((s || "template") + "-" + suf);
        const exists2 = await prisma.funnelTemplate.findUnique({
          where: { slug: a },
        });
        if (!exists2) return a;

        const h = crypto
          .createHash("sha1")
          .update(a + "|" + nowIso())
          .digest("hex")
          .slice(0, 8);
        return safeSlug(a + "-" + h);
      }

      const id = newId("ft");
      const slugBase = String(
        body.slug || baseTitle || f.title || f.name || "template",
      );
      const slug = await ensureUniqueTemplateSlug(prisma, slugBase, id);

      const createdAt = new Date();
      const updatedAt = createdAt;
      const publishedAt = createdAt;

      const definition = ver.definition || {};
      const versionCreatedAt = createdAt;

      const created = await prisma.$transaction(
        async (tx) => {
          const t = await tx.funnelTemplate.create({
            data: {
              id,
              slug,
              title: baseTitle,
              description: desc,
              difficulty: diff,
              tags,
              isPublic,
              createdAt,
              updatedAt,
              publishedAt,
            },
            select: {
              id: true,
              slug: true,
              title: true,
              description: true,
              difficulty: true,
              tags: true,
              isPublic: true,
              createdAt: true,
              updatedAt: true,
              publishedAt: true,
            },
          });

          const v = await tx.funnelTemplateVersion.create({
            data: {
              templateId: id,
              version: 1,
              definition,
              createdAt: versionCreatedAt,
            },
            select: { id: true, createdAt: true },
          });

          await tx.funnelTemplate.update({
            where: { id },
            data: { publishedVersionId: v.id },
            select: { id: true },
          });
          return { t, v };
        },
        { timeout: 20000 },
      );

      const item = templatePublicItem(created.t);
      idemStore(req, 201, {
        success: true,
        item,
        meta: { fromFunnelId: f.id, fromFunnelSlug: f.slug || null },
      });
      return res
        .status(201)
        .json({
          success: true,
          item,
          meta: { fromFunnelId: f.id, fromFunnelSlug: f.slug || null },
        });
    } catch (e) {
      if (ENV.NODE_ENV !== "production")
        console.error(
          "[funnels][admin:template:create-from-funnel]",
          e?.stack || e,
        );
      return fail(res, 500, "SERVER_ERROR", "Failed to create template");
    }
  },
);

router.post("/templates/:idOrSlug/use", async (req, res) => {
  const replay = idemReplayIfExists(req, res);
  if (replay) return;

  try {
    const prisma = await getPrisma();
    const email = getUserEmail(req.user);
    if (!email) return fail(res, 401, "UNAUTHORIZED", "Missing user email");

    const idOrSlug = String(req.params.idOrSlug || "").trim();
    if (!idOrSlug)
      return fail(res, 400, "BAD_REQUEST", "Missing template idOrSlug");

    const t = await findTemplateByIdOrSlug(prisma, idOrSlug);
    if (!t || !t.isPublic || !t.publishedAt || !t.publishedVersion)
      return fail(res, 404, "NOT_FOUND", "Template not found");

    const def = t.publishedVersion.definition || {};
    const nodes = Array.isArray(def.nodes) ? def.nodes : [];
    const edges = Array.isArray(def.edges) ? def.edges : [];
    const meta = def.meta && typeof def.meta === "object" ? def.meta : {};

    const body =
      req.body && typeof req.body === "object" && !Array.isArray(req.body)
        ? req.body
        : {};
    const baseTitle = sanitizeTitle(
      body.title || body.name || t.title || "New funnel",
    );
    const name = sanitizeTitle(body.name || baseTitle);
    const slugBase = body.slug || baseTitle;

    const id = newId("fn");
    const owner = await ensureOwnerUserByEmail(prisma, email);
    const slug = await ensureUniqueSlug(prisma, slugBase, id);

    const definition = { nodes, edges, meta };
    const createdAt = new Date();
    const updatedAt = createdAt;

    await prisma.$transaction(
      async (tx) => {
        await tx.funnel.create({
          data: {
            id,
            ownerId: owner.id,
            name,
            title: baseTitle,
            slug,
            status: "DRAFT",
            createdAt,
            updatedAt,
          },
        });
        await tx.funnelVersion.create({
          data: { funnelId: id, version: 1, definition, createdAt },
        });
      },
      { timeout: 20000 },
    );

    const item = {
      id,
      ownerEmail: String(email).toLowerCase(),
      name,
      title: baseTitle,
      slug,
      nodes,
      edges,
      meta,
      published: false,
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString(),
    };
    idemStore(req, 201, {
      success: true,
      item,
      template: {
        id: t.id,
        slug: t.slug,
        title: t.title,
        difficulty: String(t.difficulty || "NOVICE"),
      },
    });
    return res
      .status(201)
      .json({
        success: true,
        item,
        template: {
          id: t.id,
          slug: t.slug,
          title: t.title,
          difficulty: String(t.difficulty || "NOVICE"),
        },
      });
  } catch (e) {
    if (ENV.NODE_ENV !== "production")
      console.error("[funnels][templates:use]", e?.stack || e);
    return fail(res, 500, "SERVER_ERROR", "Failed to use template");
  }
});

router.get("/", async (req, res) => {
  try {
    const prisma = await getPrisma();
    const email = getUserEmail(req.user);
    const admin = isAdmin(req.user);

    // TM_FUNNELS_ARCHIVE_DELETE_V3_LIST


    const includeArchived = String(req.query.includeArchived || "").trim() === "1";



    const whereBase = admin


      ? {}


      : { owner: { email: String(email || "").toLowerCase() } };



    const where = includeArchived


      ? whereBase


      : { ...whereBase, status: { not: "ARCHIVED" } };

const funnels = await prisma.funnel.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        name: true,
        slug: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        publication: { select: { publishedAt: true, unpublishedAt: true } },
      },
    });

    const items = funnels.map((x) => ({
      id: x.id,
      title: x.title || x.name || "Funnel",
      slug: x.slug || "",
      status:
          String(x.status) === "ARCHIVED"
            ? "archived"
            : String(x.status) === "PUBLISHED" && !x.publication?.unpublishedAt
              ? "published"
              : "draft",
      published:
        String(x.status) === "PUBLISHED" &&
        !!x.publication?.publishedAt &&
        !x.publication?.unpublishedAt,
      createdAt: x.createdAt
        ? x.createdAt.toISOString?.() || x.createdAt
        : null,
      updatedAt: x.updatedAt
        ? x.updatedAt.toISOString?.() || x.updatedAt
        : null,
      publishedAt: x.publication?.publishedAt
        ? x.publication.publishedAt.toISOString?.() || x.publication.publishedAt
        : null,
    }));

    return ok(res, {
      items,
      meta: { total: items.length },
      creator: creatorOverlay(req),
    });
  } catch (e) {
    if (ENV.NODE_ENV !== "production")
      console.error("[funnels][list]", e?.stack || e);
    return fail(res, 500, "SERVER_ERROR", "Failed to list funnels");
  }
});

router.get("/:id", async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    if (!id) return fail(res, 400, "BAD_REQUEST", "Missing id");

    const prisma = await getPrisma();
    const email = getUserEmail(req.user);
    const admin = isAdmin(req.user);

    const funnel = await prisma.funnel.findUnique({
      where: { id },
      include: { owner: { select: { email: true } }, publication: true },
    });
    if (!funnel) return fail(res, 404, "NOT_FOUND", "Funnel not found");
    if (
      !admin &&
      String(funnel.owner?.email || "").toLowerCase() !==
        String(email || "").toLowerCase()
    ) {
      return fail(res, 403, "FORBIDDEN", "Access denied");
    }

    const ver = await latestVersion(prisma, id);
    const def = ver?.definition || {};
    const nodes = Array.isArray(def.nodes) ? def.nodes : [];
    const edges = Array.isArray(def.edges) ? def.edges : [];
    const meta = def.meta && typeof def.meta === "object" ? def.meta : {};

    return ok(res, {
      item: {
        id: funnel.id,
        ownerEmail: funnel.owner?.email || null,
        name: funnel.name || "",
        title: funnel.title || funnel.name || "Funnel",
        slug: funnel.slug || "",
        nodes,
        edges,
        meta,
        published:
          String(funnel.status) === "PUBLISHED" &&
          !!funnel.publication?.publishedAt &&
          !funnel.publication?.unpublishedAt,
        createdAt: funnel.createdAt
          ? funnel.createdAt.toISOString?.() || funnel.createdAt
          : null,
        updatedAt: funnel.updatedAt
          ? funnel.updatedAt.toISOString?.() || funnel.updatedAt
          : null,
        publishedAt: funnel.publication?.publishedAt
          ? funnel.publication.publishedAt.toISOString?.() ||
            funnel.publication.publishedAt
          : null,
        unpublishedAt: funnel.publication?.unpublishedAt
          ? funnel.publication.unpublishedAt.toISOString?.() ||
            funnel.publication.unpublishedAt
          : null,
        version: ver?.version || null,
      },
      creator: creatorOverlay(req),
    });
  } catch (e) {
    if (ENV.NODE_ENV !== "production")
      console.error("[funnels][detail]", e?.stack || e);
    return fail(res, 500, "SERVER_ERROR", "Failed to load funnel");
  }
});

router.post("/", async (req, res) => {
  const replay = idemReplayIfExists(req, res);
  if (replay) return;

  try {
    const prisma = await getPrisma();
    const email = getUserEmail(req.user);
    if (!email) return fail(res, 401, "UNAUTHORIZED", "Missing user email");

    const body = assertPlainObject(req.body) ? req.body : {};
    const name = sanitizeTitle(body.name || body.title || "New funnel");
    const slugBase = body.slug || name;

    const id = newId("fn");
    const owner = await ensureOwnerUserByEmail(prisma, email);
    const slug = await ensureUniqueSlug(prisma, slugBase, id);

    const nodes = Array.isArray(body.nodes) ? body.nodes : [];
    const edges = Array.isArray(body.edges) ? body.edges : [];
    const meta = assertPlainObject(body.meta) ? body.meta : {};
    const definition = { nodes, edges, meta };

    const createdAt = new Date();
    const updatedAt = createdAt;

    await prisma.$transaction(
      async (tx) => {
        const funnel = await tx.funnel.create({
          data: {
            id,
            ownerId: owner.id,
            name,
            title: name,
            slug,
            status: "DRAFT",
            createdAt,
            updatedAt,
          },
        });
        await tx.funnelVersion.create({
          data: { funnelId: funnel.id, version: 1, definition, createdAt },
        });
      },
      { timeout: 20000 },
    );

    const item = {
      id,
      ownerEmail: String(email).toLowerCase(),
      name,
      title: name,
      slug,
      nodes,
      edges,
      meta,
      published: false,
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString(),
    };
    idemStore(req, 201, { success: true, item });
    return res.status(201).json({ success: true, item });
  } catch (e) {
    if (ENV.NODE_ENV !== "production")
      console.error("[funnels][create]", e?.stack || e);
    return fail(res, 500, "SERVER_ERROR", "Failed to create funnel");
  }
});

router.put("/:id", async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    if (!id) return fail(res, 400, "BAD_REQUEST", "Missing id");

    const prisma = await getPrisma();
    const email = getUserEmail(req.user);
    const admin = isAdmin(req.user);

    const cur = await prisma.funnel.findUnique({
      where: { id },
      include: { owner: { select: { email: true } } },
    });
    if (!cur) return fail(res, 404, "NOT_FOUND", "Funnel not found");
    if (
      !admin &&
      String(cur.owner?.email || "").toLowerCase() !==
        String(email || "").toLowerCase()
    ) {
      return fail(res, 403, "FORBIDDEN", "Access denied");
    }

    let patch;
    try {
      patch = validateUpdateBody(req.body);
    } catch (e) {
      return fail(res, 400, "BAD_REQUEST", String(e.message || "Invalid body"));
    }

    const wantsDef =
      patch.nodes !== undefined ||
      patch.edges !== undefined ||
      patch.meta !== undefined;

    await prisma.$transaction(
      async (tx) => {
        const data = { updatedAt: new Date() };
        if (patch.title !== undefined) data.title = patch.title;
        if (patch.name !== undefined) data.name = patch.name;
        if (patch.slug !== undefined)
          data.slug = await ensureUniqueSlug(tx, patch.slug, id);
        await tx.funnel.update({ where: { id }, data });

        if (wantsDef) {
          const last = await tx.funnelVersion.findFirst({
            where: { funnelId: id },
            orderBy: { version: "desc" },
            select: { version: true, definition: true },
          });
          const prev = last?.definition || {};
          const nextDef = {
            nodes:
              patch.nodes !== undefined
                ? patch.nodes
                : Array.isArray(prev.nodes)
                  ? prev.nodes
                  : [],
            edges:
              patch.edges !== undefined
                ? patch.edges
                : Array.isArray(prev.edges)
                  ? prev.edges
                  : [],
            meta:
              patch.meta !== undefined
                ? patch.meta
                : prev.meta && typeof prev.meta === "object"
                  ? prev.meta
                  : {},
          };
          await tx.funnelVersion.create({
            data: {
              funnelId: id,
              version: (last?.version || 0) + 1,
              definition: nextDef,
              createdAt: new Date(),
            },
          });
        }
      },
      { timeout: 20000 },
    );

    const ver = await latestVersion(prisma, id);
    const def = ver?.definition || {};
    return ok(res, {
      item: {
        id,
        title: cur.title || cur.name || "Funnel",
        name: cur.name || "",
        slug: cur.slug || "",
        nodes: Array.isArray(def.nodes) ? def.nodes : [],
        edges: Array.isArray(def.edges) ? def.edges : [],
        meta: def.meta && typeof def.meta === "object" ? def.meta : {},
        version: ver?.version || null,
      },
      creator: creatorOverlay(req),
    });
  } catch (e) {
    if (ENV.NODE_ENV !== "production")
      console.error("[funnels][update]", e?.stack || e);
    return fail(res, 500, "SERVER_ERROR", "Failed to update funnel");
  }
});

  // ======================================================================
  // TM_FUNNELS_ARCHIVE_DELETE_V3_ROUTES
  // - archive:   POST /api/v1/funnels/:id/archive
  // - unarchive: POST /api/v1/funnels/:id/unarchive
  // - delete:    DELETE /api/v1/funnels/:id
  // Rules:
  //  - archive sets status=ARCHIVED (and unpublishes if needed)
  //  - unarchive sets status=DRAFT
  //  - delete is hard delete (cascade) but refuses when currently published (require unpublish first), unless admin
  // ======================================================================

  router.post("/:id/archive", idemGuard, async (req, res) => {
    try {
      const id = String(req.params.id || "").trim();
      if (!id) return fail(res, 400, "BAD_REQUEST", "Missing id");

      const prisma = await getPrisma();
      const email = getUserEmail(req.user);
      const admin = isAdmin(req.user);

      const cur = await prisma.funnel.findUnique({
        where: { id },
        include: { owner: { select: { email: true } }, publication: true },
      });
      if (!cur) return fail(res, 404, "NOT_FOUND", "Funnel not found");
      if (!admin && String(cur.owner?.email || "").toLowerCase() !== String(email || "").toLowerCase()) {
        return fail(res, 403, "FORBIDDEN", "Access denied");
      }

      const now = new Date();
      await prisma.$transaction(async (tx) => {
        // if currently published, mark as unpublished
        const isLive = String(cur.status) === "PUBLISHED" && !!cur.publication?.publishedAt && !cur.publication?.unpublishedAt;
        if (isLive) {
          await tx.funnelPublication.upsert({
            where: { funnelId: id },
            create: { funnelId: id, publishedVersionId: null, publishedAt: cur.publication?.publishedAt || null, unpublishedAt: now },
            update: { unpublishedAt: now },
          });
        }
        await tx.funnel.update({
          where: { id },
          data: { status: "ARCHIVED", updatedAt: now },
        });
      }, { timeout: 20000 });

      return ok(res, { item: { id, status: "archived" }, creator: creatorOverlay(req) });
    } catch (e) {
      if (ENV.NODE_ENV !== "production") console.error("[funnels][archive]", e?.stack || e);
      return fail(res, 500, "SERVER_ERROR", "Failed to archive funnel");
    }
  });

  router.post("/:id/unarchive", idemGuard, async (req, res) => {
    try {
      const id = String(req.params.id || "").trim();
      if (!id) return fail(res, 400, "BAD_REQUEST", "Missing id");

      const prisma = await getPrisma();
      const email = getUserEmail(req.user);
      const admin = isAdmin(req.user);

      const cur = await prisma.funnel.findUnique({
        where: { id },
        include: { owner: { select: { email: true } } },
      });
      if (!cur) return fail(res, 404, "NOT_FOUND", "Funnel not found");
      if (!admin && String(cur.owner?.email || "").toLowerCase() !== String(email || "").toLowerCase()) {
        return fail(res, 403, "FORBIDDEN", "Access denied");
      }

      const now = new Date();
      await prisma.funnel.update({
        where: { id },
        data: { status: "DRAFT", updatedAt: now },
      });

      return ok(res, { item: { id, status: "draft" }, creator: creatorOverlay(req) });
    } catch (e) {
      if (ENV.NODE_ENV !== "production") console.error("[funnels][unarchive]", e?.stack || e);
      return fail(res, 500, "SERVER_ERROR", "Failed to unarchive funnel");
    }
  });

  router.delete("/:id", idemGuard, async (req, res) => {
    try {
      const id = String(req.params.id || "").trim();
      if (!id) return fail(res, 400, "BAD_REQUEST", "Missing id");

      const prisma = await getPrisma();
      const email = getUserEmail(req.user);
      const admin = isAdmin(req.user);

      const cur = await prisma.funnel.findUnique({
        where: { id },
        include: { owner: { select: { email: true } }, publication: true },
      });
      if (!cur) return ok(res, { ok: true, deleted: false, reason: "not_found" });
      if (!admin && String(cur.owner?.email || "").toLowerCase() !== String(email || "").toLowerCase()) {
        return fail(res, 403, "FORBIDDEN", "Access denied");
      }

      const isLive = String(cur.status) === "PUBLISHED" && !!cur.publication?.publishedAt && !cur.publication?.unpublishedAt;
      if (isLive && !admin) {
        return fail(res, 400, "BAD_REQUEST", "Unpublish before delete");
      }

      await prisma.funnel.delete({ where: { id } });
      return ok(res, { ok: true, deleted: true, id });
    } catch (e) {
      if (ENV.NODE_ENV !== "production") console.error("[funnels][delete]", e?.stack || e);
      return fail(res, 500, "SERVER_ERROR", "Failed to delete funnel");
    }
  });



router.post(
  "/:id/publish",
  idemGuard,
  requireEntitlement("FUNNEL_PUBLISH"),
  async (req, res) => {
    try {
      const id = String(req.params.id || "").trim();
      if (!id) return fail(res, 400, "BAD_REQUEST", "Missing id");

      const prisma = await getPrisma();
      const email = getUserEmail(req.user);
      const admin = isAdmin(req.user);

      const cur = await prisma.funnel.findUnique({
        where: { id },
        include: { owner: { select: { email: true } } },
      });
      if (!cur) return fail(res, 404, "NOT_FOUND", "Funnel not found");
      if (
        !admin &&
        String(cur.owner?.email || "").toLowerCase() !==
          String(email || "").toLowerCase()
      ) {
        return fail(res, 403, "FORBIDDEN", "Access denied");
      }

      const ver = await latestVersion(prisma, id);
      if (!ver) return fail(res, 400, "BAD_REQUEST", "Missing funnel version");

      const publishedAt = new Date();
      await prisma.$transaction(
        async (tx) => {
          await tx.funnel.update({
            where: { id },
            data: { status: "PUBLISHED", updatedAt: publishedAt },
          });
          await tx.funnelPublication.upsert({
            where: { funnelId: id },
            create: {
              funnelId: id,
              publishedVersionId: ver.id,
              publishedAt,
              unpublishedAt: null,
            },
            update: {
              publishedVersionId: ver.id,
              publishedAt,
              unpublishedAt: null,
            },
          });
        },
        { timeout: 20000 },
      );

      const item = await publicPublishedProjection(prisma, id);
      return ok(res, { item, creator: creatorOverlay(req) });
    } catch (e) {
      if (ENV.NODE_ENV !== "production")
        console.error("[funnels][publish]", e?.stack || e);
      return fail(res, 500, "SERVER_ERROR", "Failed to publish funnel");
    }
  },
);

router.post("/:id/unpublish", idemGuard, async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    if (!id) return fail(res, 400, "BAD_REQUEST", "Missing id");

    const prisma = await getPrisma();
    const email = getUserEmail(req.user);
    const admin = isAdmin(req.user);

    const cur = await prisma.funnel.findUnique({
      where: { id },
      include: { owner: { select: { email: true } } },
    });
    if (!cur) return fail(res, 404, "NOT_FOUND", "Funnel not found");
    if (
      !admin &&
      String(cur.owner?.email || "").toLowerCase() !==
        String(email || "").toLowerCase()
    ) {
      return fail(res, 403, "FORBIDDEN", "Access denied");
    }

    const ts = new Date();
    await prisma.$transaction(
      async (tx) => {
        await tx.funnel.update({
          where: { id },
          data: { status: "DRAFT", updatedAt: ts },
        });
        await tx.funnelPublication.upsert({
          where: { funnelId: id },
          create: {
            funnelId: id,
            publishedVersionId: null,
            publishedAt: null,
            unpublishedAt: ts,
          },
          update: { unpublishedAt: ts },
        });
      },
      { timeout: 20000 },
    );

    return ok(res, {
      item: { id, published: false, unpublishedAt: ts.toISOString() },
      creator: creatorOverlay(req),
    });
  } catch (e) {
    if (ENV.NODE_ENV !== "production")
      console.error("[funnels][unpublish]", e?.stack || e);
    return fail(res, 500, "SERVER_ERROR", "Failed to unpublish funnel");
  }
});

export default router;
