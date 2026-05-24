<template>
  <div class="tm-fb-root" :aria-busy="loading">
    <header class="tm-fb-head">
      <div class="tm-fb-title">
        <h1>Funnel šablony</h1>
        <p>Vyber hotový funnel a během minuty ho použij nebo uprav.</p>
      </div>

      <div class="tm-fb-actions">
        <button class="tm-btn" type="button" @click="load">
          Refresh
        </button>
        <router-link class="tm-btn tm-btn--ghost" to="/funnels">
          Moje funnely
        </router-link>
      </div>
    </header>

    <section class="tm-fb-panel">
      <div class="tm-fb-filters">
        <button
          v-for="m in modes"
          :key="m"
          type="button"
          class="chip"
          :class="{ active: mode === m }"
          @click="mode = m"
        >
          {{ labelMode(m) }}
        </button>

        <div class="tm-fb-spacer"></div>

        <input
          v-model.trim="q"
          class="tm-fb-search"
          type="search"
          placeholder="Hledej šablonu…"
          aria-label="Hledat"
        />
      </div>

      <div v-if="loading" class="tm-state">Načítám…</div>
      <div v-else-if="error" class="tm-state tm-state--err">{{ error }}</div>

      <div v-else>
        <div v-if="!filtered.length" class="tm-empty">
          <div class="tm-empty-title">Žádné šablony nenalezeny</div>
          <div class="tm-empty-sub">Zkus změnit filtr nebo hledání.</div>
        </div>

        <div v-else class="tm-grid">
          <article v-for="t in filtered" :key="t._id || t.id || t.slug" class="tm-card">
            <div class="tm-card-top">
              <span class="pill">{{ displayMode(t) }}</span>
              <span v-if="t.slug" class="pill pill--soft">Public</span>
            </div>

            <h3 class="tm-card-title">{{ t.title || t.name || 'Untitled funnel' }}</h3>
            <p class="tm-card-desc">{{ t.description || t.subtitle || '—' }}</p>

            <div class="tm-card-meta">
              <span class="meta">ID: {{ t._id || t.id || '—' }}</span>
              <span v-if="t.slug" class="meta">Slug: {{ t.slug }}</span>
            </div>

            <div class="tm-card-actions">
              <button class="tm-btn tm-btn--primary" type="button" @click="openTemplate(t)">
                Otevřít
              </button>

              <button
                class="tm-btn"
                type="button"
                :disabled="creatingId === (t._id || t.id || '')"
                @click="createFromTemplate(t)"
              >
                <span v-if="creatingId === (t._id || t.id || '')">Vytvářím…</span>
                <span v-else>Vytvořit z šablony</span>
              </button>
            </div>
          </article>
        </div>
      </div>
    </section>

    <p class="tm-note">
  Tip: Vyber si šablonu a otevři ji v editoru. Pokud chceš, můžeš si z ní jedním klikem vytvořit vlastní kopii.
</p>
</div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { apiJson } from '@/api/httpClient.js'
import ENDPOINTS from '@/api/endpoints.js'

const router = useRouter()

const loading = ref(true)
const error = ref('')
const items = ref([])
const q = ref('')

const modes = ['ALL', 'NOVICE', 'MEDIUM', 'EXPERT']
const mode = ref('ALL')
const creatingId = ref('')

function labelMode (m) {
  if (m === 'ALL') return 'Vše'
  if (m === 'NOVICE') return 'Začátečník'
  if (m === 'MEDIUM') return 'Pokročilý'
  if (m === 'EXPERT') return 'Expert'
  return m
}

function normalizeItems (r) {
  const arr =
    Array.isArray(r?.items) ? r.items :
    Array.isArray(r?.data?.items) ? r.data.items :
    Array.isArray(r?.data) ? r.data :
    []
  return arr
}

function displayMode (t) {
  const m = String(t?.difficulty || t?.mode || t?.level || '').toUpperCase()
  if (m === 'NOVICE' || m === 'MEDIUM' || m === 'EXPERT') return m
  return 'ALL'
}

const filtered = computed(() => {
  const arr = Array.isArray(items.value) ? items.value : []
  const want = mode.value
  const qq = String(q.value || '').toLowerCase()

  return arr.filter((t) => {
    const m = displayMode(t)
    const okMode = (want === 'ALL') ? true : (m === want)
    if (!okMode) return false

    if (!qq) return true
    const hay = [
      t?.title, t?.name, t?.description, t?.subtitle, t?.slug, t?._id, t?.id
    ].filter(Boolean).join(' ').toLowerCase()
    return hay.includes(qq)
  })
})

async function load () {
  loading.value = true
  error.value = ''
  try {
    const m = mode.value
    const qs = (m && m !== 'ALL') ? `?difficulty=${encodeURIComponent(m)}&limit=60` : `?limit=60`
    const r = await apiJson(`${ENDPOINTS.funnels.publicList}${qs}`)
    items.value = normalizeItems(r)
  } catch (e) {
    error.value = e?.message || 'Načtení šablon selhalo.'
    items.value = []
  } finally {
    loading.value = false
  }
}

function openTemplate (t) {
  const id = t?._id || t?.id
  const slug = t?.slug

  if (slug) {
    router.push(`/f/${encodeURIComponent(String(slug))}`)
    return
  }
  if (id) {
    router.push(`/funnels/${encodeURIComponent(String(id))}/builder`)
    return
  }
  error.value = 'Chybí id/slug – nelze otevřít.'
}

async function createFromTemplate (t) {
  const id = t?._id || t?.id
  if (!id) {
    error.value = 'Chybí template id – nelze vytvořit.'
    return
  }

  creatingId.value = String(id)
  error.value = ''
  try {
    // očekávání: backend vytvoří nový funnel z template
    const createUrl = ENDPOINTS?.funnels?.create || "/api/v1/funnels";
      const res = await apiJson(createUrl, {
      method: 'POST',
      body: { fromTemplateId: String(id) }
    })

    const newId =
      res?.item?.id || res?.item?._id ||
      res?.data?._id || res?.data?.id ||
      res?._id || res?.id ||
      res?.data?.item?._id || res?.data?.item?.id
if (newId) {
      router.push(`/funnels/${encodeURIComponent(String(newId))}/builder`)
    } else {
      // když backend vrátí něco jinýho, aspoň to ukážeme jako chybu (napojení je reálný)
      error.value = 'Nepovedlo se vytvořit nový funnel ze šablony. Zkus to prosím znovu.'
    }
  } catch (e) {
    error.value = e?.message || 'Vytvoření z šablony selhalo.'
  } finally {
    creatingId.value = ''
  }
}

watch(mode, () => load())

onMounted(load)</script>

<style scoped>
.tm-fb-root{
  padding: 18px 18px 28px;
  max-width: 1200px;
  margin: 0 auto;
}
.tm-fb-head{
  display:flex;
  align-items:flex-start;
  justify-content:space-between;
  gap:14px;
  flex-wrap:wrap;
  margin-bottom:14px;
}
.tm-fb-title h1{
  margin:0;
  font-size: 26px;
  letter-spacing: .2px;
}
.tm-fb-title p{
  margin: 6px 0 0;
  opacity:.75;
}
.tm-fb-actions{
  display:flex;
  gap:10px;
  flex-wrap:wrap;
}
.tm-fb-panel{
  border: 1px solid rgba(255,255,255,.08);
  border-radius: 16px;
  background: rgba(0,0,0,.10);
  padding: 14px;
}
.tm-fb-filters{
  display:flex;
  gap:8px;
  flex-wrap:wrap;
  align-items:center;
  margin-bottom:12px;
}
.tm-fb-spacer{ flex:1; }
.tm-fb-search{
  min-width: 240px;
  padding: 9px 12px;
  border-radius: 12px;
  border: 1px solid rgba(255,255,255,.12);
  background: rgba(0,0,0,.10);
  color: inherit;
  outline: none;
}
.tm-state{
  padding: 24px;
  text-align:center;
  opacity:.8;
}
.tm-state--err{ color:#ff6b6b; }
.tm-empty{
  padding: 22px;
  text-align:center;
  opacity:.85;
}
.tm-empty-title{ font-weight:700; }
.tm-empty-sub{ margin-top:6px; opacity:.75; font-size:13px; }

.tm-grid{
  display:grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
}
.tm-card{
  border: 1px solid rgba(255,255,255,.10);
  border-radius: 16px;
  background: rgba(0,0,0,.10);
  padding: 12px;
  display:flex;
  flex-direction:column;
  gap:10px;
  transition: .15s;
}
.tm-card:hover{
  border-color: rgba(56,189,248,.65);
  transform: translateY(-2px);
}
.tm-card-top{
  display:flex;
  justify-content:flex-end;
  gap:6px;
}
.pill{
  font-size: 11px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid rgba(255,255,255,.14);
  opacity:.85;
}
.pill--soft{
  opacity:.75;
}
.tm-card-title{
  margin:0;
  font-size: 16px;
  font-weight: 750;
}
.tm-card-desc{
  margin:0;
  font-size: 13px;
  opacity:.75;
  min-height: 34px;
}
.tm-card-meta{
  display:flex;
  gap:10px;
  flex-wrap:wrap;
  opacity:.7;
  font-size: 12px;
}
.meta{ white-space: nowrap; }
.tm-card-actions{
  display:flex;
  justify-content:flex-end;
  gap:10px;
  margin-top: 4px;
}
.chip{
  padding: 7px 12px;
  border-radius: 999px;
  border: 1px solid rgba(255,255,255,.14);
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 12px;
  opacity:.9;
}
.chip.active{
  background: rgba(56,189,248,.14);
  border-color: rgba(56,189,248,.75);
}
.tm-btn{
  padding: 9px 12px;
  border-radius: 12px;
  border: 1px solid rgba(255,255,255,.14);
  background: rgba(0,0,0,.06);
  color: inherit;
  cursor: pointer;
  text-decoration: none;
  display:inline-flex;
  align-items:center;
  gap:8px;
}
.tm-btn:hover{ border-color: rgba(56,189,248,.55); }
.tm-btn--ghost{ opacity:.9; }
.tm-btn--primary{
  border-color: rgba(56,189,248,.8);
  background: rgba(56,189,248,.14);
}
.tm-note{
  margin: 10px 2px 0;
  opacity:.65;
  font-size: 12px;
}
code{ opacity:.9; }
</style>
