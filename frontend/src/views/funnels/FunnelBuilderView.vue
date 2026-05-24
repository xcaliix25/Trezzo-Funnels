<template>
  <div style="padding:24px;max-width:820px;margin:0 auto;">
    <!-- TM_FUNNELS_BUILDER_REAL_V3 -->
    <h1 style="margin:0 0 6px;font-size:18px;">Připravuji nový funnel…</h1>
    <p style="opacity:.8;margin:0 0 12px;">
      Vytvářím draft a otevírám editor.
      <span v-if="attempt" style="opacity:.8;">(pokus {{ attempt }})</span>
    </p>

    <section style="border:1px solid rgba(255,255,255,.10);border-radius:14px;padding:12px;background:rgba(255,255,255,.03);">
      <div v-if="busy" style="display:flex;gap:10px;align-items:center;">
        <div aria-hidden="true" style="width:10px;height:10px;border-radius:999px;background:rgba(99,102,241,.9);box-shadow:0 0 0 6px rgba(99,102,241,.12);"></div>
        <div style="opacity:.9;font-size:13px;">{{ statusText }}</div>
      </div>

      <div v-if="error" style="margin-top:10px;color:#ff6b6b;white-space:pre-wrap;font-size:13px;">{{ error }}</div>

      <div v-else style="margin-top:10px;opacity:.75;font-size:13px;line-height:1.35;">
        Pokud to trvá dlouho, zkus
        <button
          type="button"
          @click="retry"
          :disabled="busy"
          style="margin:0 6px;padding:6px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:transparent;color:inherit;cursor:pointer;"
        >
          Retry
        </button>
        nebo se podívej do Network (POST /api/v1/funnels).
      </div>

      <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
        <button
          type="button"
          @click="goBack"
          :disabled="busy"
          style="padding:6px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:transparent;color:inherit;cursor:pointer;opacity:.95;"
        >
          ← Zpět na funnels
        </button>

        <div v-if="lastCreatedId" style="opacity:.8;font-size:12px;display:flex;align-items:center;gap:6px;">
          <span>Poslední ID:</span>
          <code style="opacity:.9;">{{ lastCreatedId }}</code>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { apiJson } from '@/api/httpClient.js'
import ENDPOINTS from '@/api/endpoints.js'

const router = useRouter()
const route = useRoute()

const error = ref('')
const busy = ref(false)
const statusText = ref('Inicializuji…')
const attempt = ref(0)

const SS_KEY = 'trezzo:funnelBuilder:lastCreated'
const SS_LOCK = 'trezzo:funnelBuilder:lock'
const lastCreatedId = ref('')

let _mounted = true
onBeforeUnmount(() => { _mounted = false })

function nowMs () { return Date.now() }

function readLast () {
  try {
    const raw = sessionStorage.getItem(SS_KEY)
    if (!raw) return null
    const obj = JSON.parse(raw)
    if (!obj || !obj.id || !obj.ts) return null
    if (nowMs() - Number(obj.ts) > 60_000) return null // 60s
    return obj
  } catch (_) { return null }
}

function writeLast (id) {
  try { sessionStorage.setItem(SS_KEY, JSON.stringify({ id: String(id), ts: nowMs() })) } catch (_) {}
}

function lock () {
  try {
    const raw = sessionStorage.getItem(SS_LOCK)
    if (raw) {
      const obj = JSON.parse(raw)
      if (obj && obj.ts && (nowMs() - Number(obj.ts) < 10_000)) return false // 10s lock
    }
    sessionStorage.setItem(SS_LOCK, JSON.stringify({ ts: nowMs() }))
    return true
  } catch (_) { return true }
}

function unlock () {
  try { sessionStorage.removeItem(SS_LOCK) } catch (_) {}
}

function pickNewId (res) {
  return (
    res?.item?.id || res?.item?._id ||
    res?.data?.item?.id || res?.data?.item?._id ||
    res?.data?._id || res?.data?.id ||
    res?._id || res?.id
  )
}

async function createAndOpen () {
  error.value = ''
  busy.value = true
  attempt.value += 1

  // refresh-safe: if we recently created, just open it
  const prev = readLast()
  if (prev?.id) {
    lastCreatedId.value = String(prev.id)
    statusText.value = 'Nalezen nedávno vytvořený draft — otevírám editor…'
    try {
      router.replace(`/funnels/${encodeURIComponent(String(prev.id))}?mode=builder`)
      return
    } finally {
      busy.value = false
    }
  }

  // prevent double create from double mounts
  if (!lock()) {
    statusText.value = 'Probíhá vytváření… (lock)'
    setTimeout(() => {
      if (!_mounted) return
      const p = readLast()
      if (p?.id) {
        lastCreatedId.value = String(p.id)
        router.replace(`/funnels/${encodeURIComponent(String(p.id))}?mode=builder`)
      } else {
        error.value = 'Vytváření už běží, ale ID zatím není dostupné. Zkus Retry.'
      }
      busy.value = false
    }, 600)
    return
  }

  try {
    statusText.value = 'Vytvářím draft na serveru…'

    // optional: create from template
    const fromTemplateId = String(route.query.fromTemplateId || route.query.tpl || '').trim()
    const body = fromTemplateId ? { fromTemplateId } : {}

    const res = await apiJson(ENDPOINTS.funnels.list, { method: 'POST', body })
    const newId = pickNewId(res)

    if (!newId) {
      error.value = 'Backend nevrátil nové ID (zkontroluj response v Network).'
      return
    }

    lastCreatedId.value = String(newId)
    writeLast(newId)

    statusText.value = 'Hotovo — otevírám editor…'
    router.replace(`/funnels/${encodeURIComponent(String(newId))}?mode=builder`)
  } catch (e) {
    error.value = e?.message || 'Vytvoření funnelu selhalo.'
  } finally {
    unlock()
    busy.value = false
  }
}

function retry () {
  if (busy.value) return
  try { sessionStorage.removeItem(SS_KEY) } catch (_) {}
  createAndOpen()
}

function goBack () {
  try { router.push('/funnels') } catch (e) {}
}

onMounted(createAndOpen)
</script>
