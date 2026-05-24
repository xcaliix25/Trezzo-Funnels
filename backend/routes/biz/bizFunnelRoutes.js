import { createRequire as __createRequire } from "module";
const require = __createRequire(import.meta.url);

// ~/Desktop/trezzo_marketplace/backend/routes/biz/bizFunnelRoutes.js
const express = require('express');
const router = express.Router();

const {
  getFunnels,
  getFunnelById,
  createFunnel,
  updateFunnel,
  deleteFunnel,
  cloneFunnel,
  getFunnelSummary
} = require('../../controllers/biz/bizFunnelController');

// předpokládám, že už máš auth middleware:
// backend/middleware/authMiddleware.js
const { protect } = require('../../middleware/authMiddleware');

// pokud budeš mít speciální BIZ guard, můžeš ho tady později přidat
// const { requireBizAccount } = require('../../middleware/bizMiddleware');

router.use(protect);
// router.use(requireBizAccount);

// /api/biz/funnels
router
  .route('/')
  .get(getFunnels)
  .post(createFunnel);

router.get('/summary', getFunnelSummary);

router
  .route('/:id')
  .get(getFunnelById)
  .put(updateFunnel)
  .delete(deleteFunnel);

router.post('/:id/clone', cloneFunnel);

module.exports = router;
