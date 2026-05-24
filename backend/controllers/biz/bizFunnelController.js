import { createRequire as __createRequire } from "module";
const require = __createRequire(import.meta.url);

// ~/Desktop/trezzo_marketplace/backend/controllers/biz/bizFunnelController.js
const BizFunnel = require('../../models/biz/BizFunnel');

/**
 * Helper – zajištění, že uživatel má přístup k danému funnelu
 * (pro teď jen kontrola owner === req.user._id)
 */
const ensureOwnership = (funnel, userId) => {
  if (!funnel) return false;
  return String(funnel.owner) === String(userId);
};

// GET /api/biz/funnels
// ?status=active|paused|draft&includeTemplates=true|false
export const getFunnels = async (req, res, next) => {
  try {
    const { status, includeTemplates } = req.query;

    const query = {
      owner: req.user._id
    };

    if (status) {
      query.status = status;
    }

    if (includeTemplates !== 'true') {
      query.isTemplate = { $ne: true };
    }

    const funnels = await BizFunnel.find(query).sort({ createdAt: -1 });

    res.json({
      success: true,
      count: funnels.length,
      items: funnels
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/biz/funnels/:id
export const getFunnelById = async (req, res, next) => {
  try {
    const funnel = await BizFunnel.findById(req.params.id);

    if (!funnel || !ensureOwnership(funnel, req.user._id)) {
      return res.status(404).json({
        success: false,
        message: 'Funnel nebyl nalezen nebo k němu nemáš přístup.'
      });
    }

    res.json({
      success: true,
      item: funnel
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/biz/funnels
export const createFunnel = async (req, res, next) => {
  try {
    const payload = req.body || {};

    const funnel = await BizFunnel.create({
      owner: req.user._id,
      name: payload.name,
      description: payload.description || '',
      status: payload.status || 'draft',
      tags: payload.tags || [],
      period: payload.period || 'monthly',
      primaryGoal: payload.primaryGoal || {
        type: 'orders',
        value: 0,
        currency: 'CZK'
      },
      targetCpa: payload.targetCpa || 0,
      entryVolume: payload.entryVolume || 0,
      orders: payload.orders || 0,
      totalConversion: payload.totalConversion || 0,
      revenue: payload.revenue || 0,
      currency: payload.currency || 'CZK',
      stages: (payload.stages || []).map((stage, index) => ({
        name: stage.name,
        description: stage.description || '',
        type: stage.type || 'consideration',
        order: typeof stage.order === 'number' ? stage.order : index,
        expectedLeads: stage.expectedLeads || 0,
        winProbability: stage.winProbability || 0,
        channels: stage.channels || [],
        meta: stage.meta || {}
      })),
      isTemplate: !!payload.isTemplate,
      clonedFrom: payload.clonedFrom || null,
      meta: payload.meta || {}
    });

    res.status(201).json({
      success: true,
      item: funnel
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/biz/funnels/:id
export const updateFunnel = async (req, res, next) => {
  try {
    const existing = await BizFunnel.findById(req.params.id);

    if (!existing || !ensureOwnership(existing, req.user._id)) {
      return res.status(404).json({
        success: false,
        message: 'Funnel nebyl nalezen nebo k němu nemáš přístup.'
      });
    }

    const payload = req.body || {};

    if (payload.name !== undefined) existing.name = payload.name;
    if (payload.description !== undefined) existing.description = payload.description;
    if (payload.status !== undefined) existing.status = payload.status;
    if (payload.tags !== undefined) existing.tags = payload.tags;
    if (payload.period !== undefined) existing.period = payload.period;

    if (payload.primaryGoal !== undefined) existing.primaryGoal = payload.primaryGoal;
    if (payload.targetCpa !== undefined) existing.targetCpa = payload.targetCpa;
    if (payload.entryVolume !== undefined) existing.entryVolume = payload.entryVolume;
    if (payload.orders !== undefined) existing.orders = payload.orders;
    if (payload.revenue !== undefined) existing.revenue = payload.revenue;
    if (payload.currency !== undefined) existing.currency = payload.currency;

    if (Array.isArray(payload.stages)) {
      existing.stages = payload.stages.map((stage, index) => ({
        name: stage.name,
        description: stage.description || '',
        type: stage.type || 'consideration',
        order:
          typeof stage.order === 'number'
            ? stage.order
            : typeof stage.order === 'string'
            ? parseInt(stage.order, 10) || index
            : index,
        expectedLeads: stage.expectedLeads || 0,
        winProbability: stage.winProbability || 0,
        channels: stage.channels || [],
        meta: stage.meta || {}
      }));
    }

    if (payload.meta !== undefined) existing.meta = payload.meta;

    // přepočet konverze, když máme entryVolume a orders
    existing.recalculateConversions();

    await existing.save();

    res.json({
      success: true,
      item: existing
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/biz/funnels/:id
export const deleteFunnel = async (req, res, next) => {
  try {
    const existing = await BizFunnel.findById(req.params.id);

    if (!existing || !ensureOwnership(existing, req.user._id)) {
      return res.status(404).json({
        success: false,
        message: 'Funnel nebyl nalezen nebo k němu nemáš přístup.'
      });
    }

    await existing.deleteOne();

    res.json({
      success: true,
      message: 'Funnel byl odstraněn.'
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/biz/funnels/:id/clone
export const cloneFunnel = async (req, res, next) => {
  try {
    const { id } = req.params;

    const source = await BizFunnel.findById(id);

    if (!source || !ensureOwnership(source, req.user._id)) {
      return res.status(404).json({
        success: false,
        message: 'Zdrojový funnel nebyl nalezen nebo k němu nemáš přístup.'
      });
    }

    const clone = await BizFunnel.create({
      owner: req.user._id,
      name: (source.name || 'Funnel') + ' (kopie)',
      description: source.description,
      status: 'draft',
      tags: source.tags,
      period: source.period,
      primaryGoal: source.primaryGoal,
      targetCpa: source.targetCpa,
      entryVolume: source.entryVolume,
      orders: source.orders,
      totalConversion: source.totalConversion,
      revenue: source.revenue,
      currency: source.currency,
      stages: source.stages,
      isTemplate: false,
      clonedFrom: source._id,
      meta: source.meta
    });

    res.status(201).json({
      success: true,
      item: clone
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/biz/funnels/summary
// základ pro biz přehled – agregace po funnelu
export const getFunnelSummary = async (req, res, next) => {
  try {
    const ownerId = req.user._id;

    const items = await BizFunnel.find({ owner: ownerId, isTemplate: { $ne: true } });

    const summary = items.map((f) => ({
      id: f._id,
      name: f.name,
      status: f.status,
      entryVolume: f.entryVolume,
      orders: f.orders,
      revenue: f.revenue,
      totalConversion: f.totalConversion,
      stagesCount: (f.stages || []).length
    }));

    res.json({
      success: true,
      count: summary.length,
      items: summary
    });
  } catch (err) {
    next(err);
  }
};
