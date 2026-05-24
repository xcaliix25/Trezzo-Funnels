// ~/Desktop/trezzo_marketplace/backend/routes/free/freeFunnelsRoutes.js
// -----------------------------------------------------------------------------
// TrezzoMarket – FREE Funnels Routes (ULTRA FULL, ESM)
//
// Typické mountnutí v serveru:
//
//   import freeFunnelsRoutes from './routes/free/freeFunnelsRoutes.js'
//   import {
//     authenticateToken,
//     attachUser,
//     requireVerifiedUser
//   } from './middleware/authMiddleware.js'
//
//   app.use(
//     `${API_PREFIX}/free/funnels`,
//     authenticateToken,
//     attachUser,
//     requireVerifiedUser, // volitelné, ale doporučeno
//     freeFunnelsRoutes
//   )
//
// Endpoints:
//
//   GET /preview
//     → getFreeFunnelsPreview
//       - vizuální náhled funnel builderu pro FREE účet
//       - ukázkové kroky (landing → form/calendar/payment → upsell → thank-you)
//       - žádné reálné ukládání, čistá motivace pro PLUS/BIZ
//
// Do budoucna lze rozšířit např. o:
//
//   GET /ideas
//     → generované nápady na funnely podle kategorie (auta, reality, služby…)
//
//   GET /examples
//     → veřejné ukázkové funnely top uživatelů (read-only showcase)
// -----------------------------------------------------------------------------

import express from 'express'

// FREE Funnels – vizuální náhled pro FREE účet
import { getFreeFunnelsPreview } from '../../controllers/free/freeFunnelsController.js'

const router = express.Router()

// -----------------------------------------------------------------------------
// Helper: wrapAsync – jednoduchý wrapper pro async controllery
// -----------------------------------------------------------------------------
/**
 * @template {import('express').RequestHandler} T
 * @param {T} fn
 * @returns {import('express').RequestHandler}
 */
const wrapAsync = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next)
  }
}

// -----------------------------------------------------------------------------
// Helper: ensureFreeAreaAccess
//
// • FREE zóna dostupná pro: FREE, PLUS, BIZ, ADMIN
// • očekává, že authenticateToken + attachUser už proběhly (req.user existuje)
// -----------------------------------------------------------------------------
const ALLOWED_PLANS_FOR_FREE_AREA = ['FREE', 'PLUS', 'BIZ', 'ADMIN']

/**
 * @type {import('express').RequestHandler}
 */
const ensureFreeAreaAccess = (req, res, next) => {
  const user = req.user

  if (!user) {
    return res.status(401).json({
      message: 'Neautorizovaný přístup do FREE funnels zóny.'
    })
  }

  const rawPlan = user.accountType || user.plan || 'FREE'
  const plan = String(rawPlan).toUpperCase()

  if (!ALLOWED_PLANS_FOR_FREE_AREA.includes(plan)) {
    return res.status(403).json({
      message: 'Tento typ účtu nemá přístup k náhledu funnel builderu.'
    })
  }

  req.freeAreaPlan = plan
  return next()
}

// -----------------------------------------------------------------------------
// GET /api/free/funnels/preview
// -----------------------------------------------------------------------------
// @route   GET /api/free/funnels/preview
// @desc    Vizuální náhled funnel builderu pro FREE/PLUS/BIZ/ADMIN uživatele.
//
//         Očekávaný response z controlleru (shrnutí):
//         {
//           plan: 'FREE',
//           funnels: [
//             {
//               id: 'fn1',
//               name: 'Prodej auta – lead funnel',
//               targetPlan: 'PLUS',
//               steps: [
//                 { id, type: 'landing' | 'form' | 'calendar' | 'payment' | 'upsell' | 'thankyou',
//                   title, description, lockedForFree: boolean },
//                 ...
//               ]
//             },
//             ...
//           ],
//           upsell: {
//             title,
//             message,
//             ctaPrimary,
//             ctaSecondary
//           }
//         }
//
// @access  Private (JWT – řeší middleware při mountu)
// -----------------------------------------------------------------------------
router.get('/preview', ensureFreeAreaAccess, wrapAsync(getFreeFunnelsPreview))

// -----------------------------------------------------------------------------
// (PLACEHOLDERY PRO BUDOUCÍ ROZŠÍŘENÍ – NIC NENUTÍM, JEN PŘIPRAVENÉ CESTY)
// -----------------------------------------------------------------------------
//
// Příklad – nápady na funnely podle typu inzerce:
//
// import { getFunnelIdeasForFree } from '../../controllers/free/freeFunnelsIdeasController.js'
//
// router.get('/ideas', ensureFreeAreaAccess, wrapAsync(getFunnelIdeasForFree))
//
// Příklad – veřejné showcase funnelů (read-only):
//
// import { getPublicFunnelsShowcase } from '../../controllers/free/freeFunnelsExamplesController.js'
//
// router.get('/examples', wrapAsync(getPublicFunnelsShowcase))

// -----------------------------------------------------------------------------
// Export routeru
// -----------------------------------------------------------------------------
export default router
