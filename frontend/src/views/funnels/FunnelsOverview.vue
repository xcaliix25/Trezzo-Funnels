<template>
  <div class="tm-sfc-root">
    <!-- SSOT Funnels (wired) -->
      <section class="tm-card" style="margin:12px 0;padding:12px;border:1px solid rgba(255,255,255,.08);border-radius:14px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <div style="font-weight:700;font-size:16px;">Funnels</div>
</div>
          <button type="button" @click="load" style="padding:8px 10px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:transparent;color:inherit;">
            Refresh
          </button>
            <!-- TM_FUNNELS_OVERVIEW_CTA_V2 -->
            <router-link
              to="/funnels/blueprints"
              style="padding:8px 10px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:inherit;text-decoration:none;"
            >
              Šablony
            </router-link>
            <button
              type="button"
              @click="createNew"
              style="padding:8px 10px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(99,102,241,.16);color:inherit;"
            >
              Nový funnel
            </button>

            
        </div>
    
        <div v-if="loading" style="margin-top:10px;opacity:.8;">Načítám…</div>
        <div v-else-if="error" style="margin-top:10px;color:#ff6b6b;white-space:pre-wrap;">{{ error }}</div>
    
        <div v-else style="margin-top:10px;display:grid;gap:10px;">
          <div style="display:flex;gap:10px;flex-wrap:wrap;opacity:.9;font-size:13px;">
            <span><b>Celkem:</b> {{ stats.total }}</span>
              <span><b>Published:</b> {{ stats.published }}</span>
              <span><b>Drafts:</b> {{ stats.drafts }}</span>
                <span><b>Archived:</b> {{ stats.archived }}</span>
          </div>
    
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div style="font-weight:600;">Moje funnels (list)</div>
            <router-link to="/funnels" style="opacity:.85;text-decoration:underline;">Otevřít</router-link>
              <label style="display:inline-flex;gap:8px;align-items:center;opacity:.9;font-size:13px;cursor:pointer;margin-left:10px;">
                <input type="checkbox" v-model="includeArchived" />
                Zobrazit archiv
              </label>
              <!-- TM_FUNNELS_ARCHIVE_UI_V3 -->
          </div>
    
          <div v-if="!items?.length" style="opacity:.8;">Zatím žádné funnels.</div>
          <div v-else style="display:grid;gap:8px;">
            <div v-for="it in items" :key="it._id || it.id" style="padding:10px;border-radius:12px;border:1px solid rgba(255,255,255,.10);">
              <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                <div>
                  <div style="font-weight:700;">{{ it.title || it.name || 'Untitled funnel' }}</div>
                  <div style="opacity:.75;font-size:12px;">ID: {{ it._id || it.id }}</div>
                </div>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                  <router-link :to="'/funnels/' + (it._id || it.id)" style="text-decoration:underline;opacity:.9;">Detail</router-link>
                  <button
                    type="button"
                    @click="toggleArchive(it)"
                    style="padding:6px 8px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:transparent;color:inherit;opacity:.95;"
                  >
                    <span v-if="String(it.status||'').toLowerCase()==='archived'">♻️ Unarchive</span>
                    <span v-else>🗄️ Archive</span>
                  </button>
                  <button
                    type="button"
                    @click="deleteFunnel(it)"
                    style="padding:6px 8px;border-radius:10px;border:1px solid rgba(255,100,100,.35);background:rgba(255,0,0,.06);color:inherit;"
                  >
                    🗑️ Delete
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </template>

<script setup>

import { onMounted, ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'

/* SSOT_FUNNELS_OVERVIEW_WIRED */
const loading = ref(true)
const error = ref('')
const overview = ref(null)
  const router = useRouter()
const items = ref([])
    const includeArchived = ref(false) // TM_FUNNELS_ARCHIVE_UI_V3

  watch(includeArchived, () => { load() }) // TM_FUNNELS_ARCHIVE_UI_V3_WATCH
  const listTotal = ref(0)

  const stats = computed(() => {
    const arr = Array.isArray(items.value) ? items.value : []
    const total = Number(listTotal.value ?? arr.length ?? 0)
    const published = arr.filter((it) => it && (it.published === true || String(it.status || '').toLowerCase() === 'published')).length
          const drafts = arr.filter((it) => it && String(it.status || '').toLowerCase() === 'draft').length
      const archived = arr.filter((it) => it && String(it.status || '').toLowerCase() === 'archived').length
      return { total, published, drafts, archived }
  })

async function load() {
  loading.value = true
  error.value = ''
  try {
    const o = await apiJson(ENDPOINTS.funnels.overview)
    overview.value = o
    const listUrl = includeArchived.value ? (ENDPOINTS.funnels.list + '?includeArchived=1') : ENDPOINTS.funnels.list
      const l = await apiJson(listUrl)
      const arr = Array.isArray(l?.items) ? l.items : (Array.isArray(l?.data?.items) ? l.data.items : [])
      items.value = arr
      listTotal.value = Number(l?.meta?.total ?? l?.data?.meta?.total ?? arr.length ?? 0)
  } catch (e) {
    error.value = e?.message || 'Nepodařilo se načíst funnels.'
  } finally {
    loading.value = false
  }
}

async function createNew () {
    error.value = ''
    try {
      // create blank funnel (backend should return id)
      const res = await apiJson(ENDPOINTS.funnels.list, { method: 'POST', body: {} })
      const newId =
        res?.data?._id || res?.data?.id ||
        res?._id || res?.id ||
        res?.data?.item?._id || res?.data?.item?.id
      if (newId) {
        router.push(`/funnels/${encodeURIComponent(String(newId))}/builder`)
      } else {
        error.value = 'Nepovedlo se vytvořit nový funnel. Zkus to prosím znovu.'
      }
    } catch (e) {
      error.value = e?.message || 'Vytvoření funnelu selhalo.'
    }
  }

  
  async function toggleArchive(it){
    error.value = ''
    const fid = String(it?._id || it?.id || '')
    if (!fid) return
    try {
      const st = String(it?.status || '').toLowerCase()
      const url = ENDPOINTS.funnels.byId(fid) + (st === 'archived' ? '/unarchive' : '/archive')
      await apiJson(url, { method: 'POST' })
      await load()
    } catch(e){
      error.value = e?.message || 'Archive/unarchive selhal.'
    }
  }

  async function deleteFunnel(it){
    error.value = ''
    const fid = String(it?._id || it?.id || '')
    if (!fid) return
    if (!confirm('Opravdu smazat funnel?')) return
    try {
      const url = ENDPOINTS.funnels.byId(fid)
      await apiJson(url, { method: 'DELETE' })
      await load()
    } catch(e){
      error.value = e?.message || 'Smazání selhalo.'
    }
  }

  onMounted(load)

import { apiJson } from '@/api/httpClient.js'
import ENDPOINTS from '@/api/endpoints.js'
// STUB: autogenerated to keep dev server running
</script>

<style scoped>
</style>
