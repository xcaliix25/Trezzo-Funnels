// ~/Desktop/trezzo_marketplace/backend/controllers/free/freeFunnelsController.js
// -----------------------------------------------------------------------------
// TrezzoMarket – FREE Funnels Preview Controller (ESM, ULTRA FULL)
//
// Endpoint (mount ve freeAccountRoutes.js):
//   GET /api/free/account/funnels/preview → getFreeFunnelsPreview
//
// Cíl:
//  - ukázat FREE uživateli, jak vypadá funnel builder
//  - jen vizuální náhled kroků (landing → offer → upsell → thank-you)
//  - reálné vytváření funnelů až v PLUS/BIZ účtech
//
// Response shape (pro frontend):
//  {
//    plan: 'FREE' | 'PLUS' | 'BIZ' | 'ADMIN',
//    funnels: [
//      {
//        id: string,
//        name: string,
//        targetPlan: 'PLUS' | 'BIZ',
//        useCase: string,
//        estimatedConversionBoost: number, // 0–100 (od oka)
//        steps: [
//          {
//            id: string,
//            type: 'landing' | 'form' | 'calendar' | 'payment' | 'upsell' | 'thankyou',
//            title: string,
//            description: string,
//            lockedForFree: boolean,
//            recommendedWidgets?: string[]
//          }
//        ]
//      }
//    ],
//    funnelStepTypes: string[],
//    totals: { funnelsCount: number, stepsTotal: number },
//    upsell: { title, message, ctaPrimary, ctaSecondary },
//    metadata: { usedDemoFallback: boolean }
//  }
// -----------------------------------------------------------------------------

// Pokud máš někde společné konstanty (ACCOUNT_PLANS apod.), můžeš je sem importovat.
// Tady držíme lokálně, aby controller byl self-contained.
export const ACCOUNT_PLANS = {
  FREE: 'FREE',
  PLUS: 'PLUS',
  BIZ: 'BIZ',
  ADMIN: 'ADMIN'
}

const FUNNEL_STEP_TYPES = [
  'landing',
  'form',
  'calendar',
  'payment',
  'upsell',
  'thankyou'
]

function normalizePlan(plan) {
  if (!plan) return ACCOUNT_PLANS.FREE
  const upper = String(plan).toUpperCase()
  if (Object.values(ACCOUNT_PLANS).includes(upper)) return upper
  return upper
}

/**
 * Sestavení demo funnelů pro FREE náhled.
 * Tyto funnely jsou čistě ukázkové – nepíšou se do DB.
 */
function buildDemoFunnels() {
  return [
    {
      id: 'fn1',
      name: 'Prodej auta – lead funnel',
      useCase: 'Získání kvalitních leadů na prodej vozu.',
      targetPlan: ACCOUNT_PLANS.PLUS,
      estimatedConversionBoost: 35,
      steps: [
        {
          id: 'fn1-s1',
          type: 'landing',
          title: 'Landing stránka s fotkami auta',
          description:
            'Představ auto s TOP fotkami, benefity, technickými údaji a výrazným CTA.',
          lockedForFree: false,
          recommendedWidgets: ['gallery', 'specs', 'trust-badges', 'cta-button']
        },
        {
          id: 'fn1-s2',
          type: 'form',
          title: 'Kontaktní formulář na zájemce',
          description:
            'Zájemce vyplní jméno, e-mail, telefon a preferovaný termín prohlídky.',
          lockedForFree: true,
          recommendedWidgets: ['contact-form', 'gdpr-checkbox']
        },
        {
          id: 'fn1-s3',
          type: 'upsell',
          title: 'Nabídka doplňkových služeb',
          description:
            'Přidej možnost dovozu auta, přihlášení, STK, pojištění nebo detailní diagnostiky.',
          lockedForFree: true,
          recommendedWidgets: ['service-list', 'price-table']
        },
        {
          id: 'fn1-s4',
          type: 'thankyou',
          title: 'Děkovací stránka',
          description:
            'Potvrzení odeslání formuláře, přehled dalších kroků a kontakty na tebe.',
          lockedForFree: false,
          recommendedWidgets: ['summary', 'contact', 'map']
        }
      ]
    },
    {
      id: 'fn2',
      name: 'Půjčovna čističe – booking funnel',
      useCase: 'Rezervace termínu čištění nebo půjčení stroje.',
      targetPlan: ACCOUNT_PLANS.PLUS,
      estimatedConversionBoost: 42,
      steps: [
        {
          id: 'fn2-s1',
          type: 'landing',
          title: 'Landing s ukázkou před/po',
          description:
            'Fotky sedaček, koberců a interiéru před a po čištění, včetně krátkého popisu služby.',
          lockedForFree: false,
          recommendedWidgets: ['before-after-gallery', 'reviews', 'cta-button']
        },
        {
          id: 'fn2-s2',
          type: 'calendar',
          title: 'Výběr termínu',
          description:
            'Zákazník si vybere konkrétní den a čas pro půjčení stroje nebo příjezd technika.',
          lockedForFree: true,
          recommendedWidgets: ['booking-calendar']
        },
        {
          id: 'fn2-s3',
          type: 'payment',
          title: 'Rezervační platba online',
          description:
            'Možnost zaplatit zálohu nebo celý výkon předem přes platební bránu (Stripe).',
          lockedForFree: true,
          recommendedWidgets: ['payment-widget', 'order-summary']
        },
        {
          id: 'fn2-s4',
          type: 'thankyou',
          title: 'Potvrzení rezervace',
          description:
            'Souhrn rezervace, QR kód / číslo rezervace a kontakty na provozovnu.',
          lockedForFree: false,
          recommendedWidgets: ['reservation-summary', 'contact', 'map']
        }
      ]
    },
    {
      id: 'fn3',
      name: 'Digitální produkt – e-book funnel',
      useCase: 'Prodej e-booku nebo online checklistu.',
      targetPlan: ACCOUNT_PLANS.BIZ,
      estimatedConversionBoost: 50,
      steps: [
        {
          id: 'fn3-s1',
          type: 'landing',
          title: 'Landing stránka e-booku',
          description:
            'Popis e-booku, obsah kapitoly, ukázky stránek a reference zákazníků.',
          lockedForFree: false,
          recommendedWidgets: ['hero', 'chapter-list', 'testimonials']
        },
        {
          id: 'fn3-s2',
          type: 'form',
          title: 'Lead magnet / newsletter',
          description:
            'Nabídni část e-booku zdarma výměnou za e-mail adresu pro budoucí kampaně.',
          lockedForFree: true,
          recommendedWidgets: ['lead-form', 'gdpr-consent']
        },
        {
          id: 'fn3-s3',
          type: 'payment',
          title: 'Okno pro nákup e-booku',
          description:
            'Jednoduchý nákupní krok s výběrem variant (basic, premium, bundle).',
          lockedForFree: true,
          recommendedWidgets: ['checkout', 'pricing-options']
        },
        {
          id: 'fn3-s4',
          type: 'thankyou',
          title: 'Děkovací stránka + přístup',
          description:
            'Po zaplacení se zobrazí instrukce pro stažení e-booku a další upsell (např. konzultace).',
          lockedForFree: true,
          recommendedWidgets: ['download-info', 'upsell-box']
        }
      ]
    }
  ]
}

/**
 * Upsell messaging – liší se podle plánu.
 */
function buildFunnelsUpsell(accountTypeRaw) {
  const plan = normalizePlan(accountTypeRaw)

  if (plan === ACCOUNT_PLANS.FREE) {
    return {
      title: 'Funnel builder odemykáš v PLUS/BIZ účtu',
      message:
        'Ve FREE verzi vidíš jen ukázku kroků. V PLUS a BIZ účtech můžeš tvořit plně funkční prodejní funnely s formuláři, kalendářem, platbami a automatizacemi.',
      ctaPrimary: '🚀 Chci vlastní funnel (PLUS)',
      ctaSecondary: '🧱 Mám firmu – zajímá mě BIZ'
    }
  }

  if (plan === ACCOUNT_PLANS.PLUS) {
    return {
      title: 'Vytvoř si první funnel v PLUS účtu',
      message:
        'Nastav prodejní cestu pro své služby nebo digitální produkty. Spoj landing, formulář, kalendář a platbu do jedné cesty.',
      ctaPrimary: '🧭 Spustit funnel builder',
      ctaSecondary: '📊 Podívat se na statistiky funnelů'
    }
  }

  if (plan === ACCOUNT_PLANS.BIZ) {
    return {
      title: 'Funnel builder pro BIZ – týmová hra',
      message:
        'Tvoř prodejní cesty pro celý tým, sleduj výkon kampaní a škáluj byznys přes automatizované funnely.',
      ctaPrimary: '🏗️ Spravovat firemní funnely',
      ctaSecondary: '🧩 Napojit na CRM a analytiku'
    }
  }

  // ADMIN / jiný plán
  return {
    title: 'Funnel builder (admin náhled)',
    message:
      'Zde se běžným uživatelům zobrazuje demo funnel builderu s upsellem na PLUS/BIZ.',
    ctaPrimary: 'Otevřít admin přehled funnelů',
    ctaSecondary: 'Upravit messaging / plány'
  }
}

/**
 * GET /api/free/account/funnels/preview
 * Vizuální náhled funnel builderu pro FREE (a entry) účet.
 */
export async function getFreeFunnelsPreview(req, res) {
  try {
    const user = req.user || null
    const accountType = normalizePlan(user?.accountType || user?.plan || 'FREE')

    const funnels = buildDemoFunnels()
    const stepsTotal = funnels.reduce(
      (sum, f) => sum + (Array.isArray(f.steps) ? f.steps.length : 0),
      0
    )

    const upsell = buildFunnelsUpsell(accountType)

    return res.json({
      plan: accountType,
      funnels,
      funnelStepTypes: FUNNEL_STEP_TYPES,
      totals: {
        funnelsCount: funnels.length,
        stepsTotal
      },
      metadata: {
        usedDemoFallback: true, // zatím vždy demo – reálné funnely až v PLUS/BIZ
        builderAvailableFromPlan: ACCOUNT_PLANS.PLUS
      },
      upsell
    })
  } catch (err) {
    console.error('getFreeFunnelsPreview error:', err)
    return res.status(500).json({
      message: 'Chyba při načítání funnel preview pro FREE účet.'
    })
  }
}

export default {
  getFreeFunnelsPreview
}
