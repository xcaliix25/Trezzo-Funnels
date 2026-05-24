/* TM_FUNNEL_EDITOR_V1 */ /* TM_FUNNEL_AUTOSAVE_MODES_V2 */
<template>
  <div
    class="tm-funnel-layout3"
    style="
      display: grid;
      grid-template-columns: 280px minmax(0, 1fr) 340px;
      gap: 12px;
      min-height: 560px;
    "
  >
    <!-- Palette -->
    <div
      class="tm-funnel-panel tm-funnel-panel--left"
      style="
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 14px;
        padding: 10px;
        background: rgba(0, 0, 0, 0.12);
        overflow: hidden;
      "
    >
      <div style="font-weight: 700; margin-bottom: 8px">Palette</div>
      <div style="opacity: 0.75; font-size: 12px; margin-bottom: 10px">
        Mode: <b>{{ mode }}</b>
      </div>

      <div style="display: grid; gap: 8px">
        <button
          type="button"
          @click="addNode('start')"
          :disabled="busy"
          style="
            text-align: left;
            padding: 10px;
            border-radius: 12px;
            border: 1px solid rgba(255, 255, 255, 0.1);
            background: transparent;
            color: inherit;
          "
        >
          ➕ Start
          <div style="opacity: 0.75; font-size: 12px">Vstup do funnelu</div>
        </button>

        <!-- TM_FUNNEL_TOPBAR_STICKY_V2 -->

        <div
          class="tm-funnel-share tm-funnel-topbar-sticky"
          style="
            margin-top: 6px;
            display: flex;
            gap: 8px;
            align-items: center;
            flex-wrap: wrap;
          "
        >
          <template v-if="shareUrl">
            <input
              :value="shareUrl"
              readonly
              style="
                flex: 1;
                padding: 8px 10px;
                border-radius: 10px;
                border: 1px solid rgba(148, 163, 184, 0.35);
                background: rgba(2, 6, 23, 0.35);
                color: inherit;
              "
            />
            <button
              type="button"
              class="btn ghost sm"
              @click="
                () => {
                  try {
                    navigator.clipboard.writeText(shareUrl);
                  } catch (e) {}
                }
              "
            >
              📎 Kopírovat
            </button>
            <a
              class="btn ghost sm"
              :href="shareUrl"
              target="_blank"
              rel="noopener"
              >🌍 Otevřít</a
            >
            <span v-if="isPublic" style="opacity: 0.75; font-size: 12px"
              >Public view (read-only)</span
            >

            <!-- TM_FUNNEL_LEAVE_MODAL_TEMPLATE_V4 -->
            <div
              v-if="leaveModal && leaveModal.open"
              class="tm-modal-backdrop"
              @click.self="_closeLeaveModal"
            >
              <div class="tm-modal">
                <div class="tm-modal-card">
                  <div class="tm-modal-head">
                    <div class="tm-modal-title">Máš neuložené změny</div>
                    <button
                      class="tm-btn tm-btn-ghost tm-btn-sm"
                      type="button"
                      @click="_closeLeaveModal"
                    >
                      ✕
                    </button>
                  </div>

                  <div class="tm-modal-body">
                    <p style="margin: 0 0 0.75rem 0; opacity: 0.9">
                      Chceš uložit změny před odchodem ze stránky?
                    </p>
                    <p style="margin: 0; opacity: 0.75; font-size: 0.95em">
                      Tip: když uložíš, funnel zůstane jako rozpracovaný (dokud
                      ho nepublikneš).
                    </p>
                  </div>

                  <div class="tm-modal-actions">
                    <button
                      class="tm-btn tm-btn-ghost"
                      type="button"
                      @click="_closeLeaveModal"
                      :disabled="leaveModal.busy"
                    >
                      Zůstat
                    </button>

                    <button
                      class="tm-btn tm-btn-danger"
                      type="button"
                      @click="_leaveDiscardAndGo"
                      :disabled="leaveModal.busy"
                    >
                      Odejít bez uložení
                    </button>

                    <button
                      class="tm-btn tm-btn-primary"
                      type="button"
                      @click="_leaveSaveAndGo"
                      :disabled="leaveModal.busy"
                    >
                      <span v-if="leaveModal.busy">Ukládám…</span>
                      <span v-else>Uložit a odejít</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </template>

          <template v-else>
            <template v-if="!isPublic">
              <span style="opacity: 0.75; font-size: 12px">
                🔒 Funnel není publikovaný – nejdřív publikuj, aby šel sdílet.
              </span>
              <button
                type="button"
                class="btn ghost sm"
                :disabled="busy"
                @click="publish"
              >
                🚀 Publikovat
              </button>
            </template>
          </template>

          <!-- TM_SAVE_NOW_HOTKEY_V1 -->
          <button
            v-if="!isPublic"
            type="button"
            class="btn ghost sm"
            :disabled="busy || saving"
            @click="saveNow()"
            title="Uložit (Ctrl/Cmd+S)"
          >
            💾 Uložit
          </button>
          <button
            v-if="!isPublic"
            class="tm-btn tm-btn--success"
            type="button"
            :disabled="busy || saving"
            @click="goToFinalize"
          >
            🚀 Dokončit projekt
          </button>
          <!-- TM_FUNNEL_DETAIL_ARCHIVE_UI_V3 -->
          <button
            v-if="!isPublic"
            type="button"
            class="btn ghost sm"
            :disabled="busy"
            @click="toggleArchive()"
            :title="isArchived ? 'Obnovit z archivu' : 'Odložit do archivu'"
          >
            <span v-if="isArchived">♻️ Unarchive</span>
            <span v-else>🗄️ Archive</span>
          </button>

          <button
            v-if="!isPublic"
            type="button"
            class="btn ghost sm"
            :disabled="busy"
            @click="deleteFunnel()"
            title="Smazat funnel"
          >
            🗑️ Delete
          </button>

          <!-- TM_PUBLISH_STATUS_PILL_V1 -->
          <span
            v-if="!isPublic"
            :title="
              isPublished
                ? dirty
                  ? 'Publikováno, ale máš nepublikované změny'
                  : 'Publikováno'
                : dirty
                  ? 'Draft se změnami'
                  : 'Draft'
            "
            class="tm-funnel-chip tm-funnel-chip--publish"
          >
            <span v-if="isPublished" style="opacity: 0.95">✅ Published</span>
            <span
              v-if="isPublished"
              style="opacity: 0.75; font-size: 12px; margin-left: 8px"
            >
              Publikováno: {{ publishedAtText }}
            </span>
            <span v-else style="opacity: 0.9">📝 Draft</span>

            <span
              v-if="dirty"
              class="tm-funnel-chip-badge tm-funnel-chip-badge--danger"
              title="Změny nejsou publikované"
              >nepublikované změny</span
            >

            <button
              v-if="isPublished"
              type="button"
              class="btn ghost sm"
              :disabled="busy"
              @click="unpublish()"
              title="Zrušit publikaci"
            >
              🧯 Unpublish
            </button>
          </span>

          <!-- TM_HISTORY_CHIP_V1 -->
          <span
            title="Undo/Redo history"
            class="tm-funnel-chip tm-funnel-chip--history"
          >
            <button
              type="button"
              class="btn ghost sm"
              :disabled="busy || Number(_histIdx) <= 0"
              @click="undo()"
              title="Undo (Ctrl/Cmd+Z)"
            >
              ⟲ Undo
            </button>
            <button
              type="button"
              class="btn ghost sm"
              :disabled="
                busy ||
                Number(_histIdx) >=
                  (Array.isArray(_hist)
                    ? _hist.length - 1
                    : Array.isArray(_hist.value)
                      ? _hist.value.length - 1
                      : -1)
              "
              @click="redo()"
              title="Redo (Ctrl+Y / Cmd+Shift+Z)"
            >
              ⟳ Redo
            </button>

            <span style="opacity: 0.85">
              History
              <b>{{ Math.max(0, Number(_histIdx) + 1) }}</b
              >/<span>{{
                Array.isArray(_hist)
                  ? _hist.length
                  : Array.isArray(_hist.value)
                    ? _hist.value.length
                    : 0
              }}</span>
            </span>
          </span>

          <!-- TM_FUNNEL_PUBLIC_LINK_UI_V3 -->
          <button
            v-if="isPublished && item && item.slug"
            type="button"
            class="btn ghost sm"
            :disabled="busy"
            @click="openPublicLink()"
            title="Otevřít veřejný odkaz"
          >
            👁 Public
          </button>

          <button
            v-if="isPublished && item && item.slug"
            type="button"
            class="btn ghost sm"
            :disabled="busy"
            @click="copyPublicLink()"
            title="Zkopírovat veřejný odkaz"
          >
            🔗 Copy link
          </button>
        </div>

        <button
          type="button"
          @click="addNode('step')"
          :disabled="busy"
          style="
            text-align: left;
            padding: 10px;
            border-radius: 12px;
            border: 1px solid rgba(255, 255, 255, 0.1);
            background: transparent;
            color: inherit;
          "
        >
          ➕ Step
          <div style="opacity: 0.75; font-size: 12px">
            Krok / stránka / akce
          </div>
        </button>

        <button
          v-if="mode !== 'novice'"
          type="button"
          @click="addNode('condition')"
          :disabled="busy"
          style="
            text-align: left;
            padding: 10px;
            border-radius: 12px;
            border: 1px solid rgba(255, 255, 255, 0.1);
            background: transparent;
            color: inherit;
          "
        >
          ➕ Condition
          <div style="opacity: 0.75; font-size: 12px">Rozhodovací uzel</div>
        </button>

        <button
          v-if="mode === 'expert'"
          type="button"
          @click="addNode('action')"
          :disabled="busy"
          style="
            text-align: left;
            padding: 10px;
            border-radius: 12px;
            border: 1px solid rgba(255, 255, 255, 0.1);
            background: transparent;
            color: inherit;
          "
        >
          ➕ Action
          <div style="opacity: 0.75; font-size: 12px">
            Webhook / event / advanced
          </div>
        </button>

        <div style="margin-top: 12px; opacity: 0.75; font-size: 12px">
          Tip: Drag&drop dorazí v další iteraci. Teď tlačítka. Teď tlačítka.
        </div>
      </div>

      <!-- Canvas -->
      <div
        class="tm-funnel-canvas"
        style="
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 14px;
          overflow: hidden;
          background: rgba(0, 0, 0, 0.1);
          min-height: 560px;
          min-width: 0;
        "
      >
        <div v-if="!vueFlowReady" style="padding: 14px; opacity: 0.85">
          VueFlow není připraven (deps). Zkus <code>npm i</code> / refresh.
        </div>

        <VueFlow
          v-else
          v-model:nodes="nodes"
          v-model:edges="edges"
          :fit-view="true"
          :default-viewport="{ x: 0, y: 0, zoom: 1 }"
          @connect="onConnect"
          @node-click="onNodeClick"
          style="width: 100%; height: 100%; min-height: 560px"
        >
          <Background />
          <MiniMap />
          <Controls />
        </VueFlow>
      </div>

      <!-- Inspector -->
      <div
        class="tm-funnel-panel tm-funnel-panel--right"
        style="
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 14px;
          padding: 10px;
          background: rgba(0, 0, 0, 0.12);
          min-width: 0;
        "
      >
        <div
          class="tm-funnel-inspector-head"
          style="
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
          "
        >
          <div class="tm-funnel-inspector-head__title" style="font-weight: 700">
            Inspector
          </div>
          <button
            v-if="selectedNodeId"
            type="button"
            @click="deleteSelected"
            :disabled="busy"
            style="
              padding: 6px 10px;
              border-radius: 12px;
              border: 1px solid rgba(255, 255, 255, 0.14);
              background: transparent;
              color: inherit;
            "
          >
            Delete
          </button>
        </div>

        <div
          v-if="!selectedNode"
          style="margin-top: 10px; opacity: 0.75; font-size: 12px"
        >
          Klikni na node v canvasu.
        </div>

        <div v-else style="margin-top: 10px; display: grid; gap: 10px">
          <div
            style="
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 10px;
            "
          >
            <div
              style="
                display: flex;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
              "
            >
              <div style="font-size: 12px; opacity: 0.85">Type</div>
              <div
                style="
                  font-size: 12px;
                  padding: 2px 8px;
                  border-radius: 999px;
                  border: 1px solid rgba(255, 255, 255, 0.16);
                  opacity: 0.95;
                "
              >
                {{ selectedNodeKind }}
              </div>
            </div>
            <div
              v-if="dirty"
              style="
                font-size: 12px;
                opacity: 0.9;
                padding: 2px 8px;
                border-radius: 999px;
                border: 1px solid rgba(255, 255, 255, 0.16);
              "
            >
              Unsaved
            </div>
          </div>

          <div style="display: grid; gap: 6px">
            <label style="font-size: 12px; opacity: 0.85">Label</label>
            <input
              v-model="selectedNodeLabel"
              @input="applySelectedLabel"
              style="
                padding: 10px;
                border-radius: 12px;
                border: 1px solid rgba(255, 255, 255, 0.14);
                background: rgba(0, 0, 0, 0.1);
                color: inherit;
              "
            />
          </div>

          <div style="display: grid; gap: 6px">
            <label style="font-size: 12px; opacity: 0.85">Description</label>
            <textarea
              v-model="selectedNodeDesc"
              @input="applySelectedDesc"
              rows="3"
              style="
                padding: 10px;
                border-radius: 12px;
                border: 1px solid rgba(255, 255, 255, 0.14);
                background: rgba(0, 0, 0, 0.1);
                color: inherit;
                resize: vertical;
              "
            ></textarea>
          </div>

          <div
            v-if="selectedNodeKind === 'action' && isExpert"
            style="display: grid; gap: 6px"
          >
            <label style="font-size: 12px; opacity: 0.85">Action URL</label>
            <input
              v-model="selectedNodeActionUrl"
              @input="applySelectedActionUrl"
              placeholder="https://..."
              style="
                padding: 10px;
                border-radius: 12px;
                border: 1px solid rgba(255, 255, 255, 0.14);
                background: rgba(0, 0, 0, 0.1);
                color: inherit;
              "
            />
            <div style="opacity: 0.7; font-size: 12px">
              Webhook / event endpoint (expert).
            </div>
          </div>

          <div
            v-if="selectedNodeKind === 'condition' && !isNovice"
            style="display: grid; gap: 10px"
          >
            <div style="display: grid; gap: 6px">
              <label style="font-size: 12px; opacity: 0.85"
                >Conditions (rules)</label
              >
              <div
                v-if="!selectedNodeConditions.length"
                style="opacity: 0.75; font-size: 12px"
              >
                Žádná pravidla. Přidej rule níže.
              </div>

              <div
                v-for="(r, idx) in selectedNodeConditions"
                :key="idx"
                style="
                  display: grid;
                  grid-template-columns: 1fr 1fr 1fr auto;
                  gap: 8px;
                  align-items: center;
                "
              >
                <input
                  v-model="r.field"
                  @input="applySelectedConditions()"
                  placeholder="field (např. utm_source)"
                  style="
                    padding: 10px;
                    border-radius: 12px;
                    border: 1px solid rgba(255, 255, 255, 0.14);
                    background: rgba(0, 0, 0, 0.1);
                    color: inherit;
                  "
                />
                <select
                  v-model="r.op"
                  @change="applySelectedConditions()"
                  style="
                    padding: 10px;
                    border-radius: 12px;
                    border: 1px solid rgba(255, 255, 255, 0.14);
                    background: rgba(0, 0, 0, 0.1);
                    color: inherit;
                  "
                >
                  <option value="eq">=</option>
                  <option value="neq">!=</option>
                  <option value="contains">contains</option>
                  <option value="gt">&gt;</option>
                  <option value="gte">&gt;=</option>
                  <option value="lt">&lt;</option>
                  <option value="lte">&lt;=</option>
                </select>
                <input
                  v-model="r.value"
                  @input="applySelectedConditions()"
                  placeholder="value"
                  style="
                    padding: 10px;
                    border-radius: 12px;
                    border: 1px solid rgba(255, 255, 255, 0.14);
                    background: rgba(0, 0, 0, 0.1);
                    color: inherit;
                  "
                />
                <button
                  type="button"
                  @click="removeConditionRule(idx)"
                  :disabled="busy"
                  style="
                    padding: 8px 10px;
                    border-radius: 12px;
                    border: 1px solid rgba(255, 255, 255, 0.14);
                    background: transparent;
                    color: inherit;
                  "
                >
                  ✕
                </button>
              </div>

              <div style="display: flex; gap: 8px; flex-wrap: wrap">
                <button
                  type="button"
                  @click="addConditionRule()"
                  :disabled="busy"
                  style="
                    padding: 8px 10px;
                    border-radius: 12px;
                    border: 1px solid rgba(255, 255, 255, 0.14);
                    background: transparent;
                    color: inherit;
                  "
                >
                  ➕ Add rule
                </button>
              </div>

              <div style="opacity: 0.7; font-size: 12px">
                Pozn.: UI je pro editaci. Vyhodnocení rules (runtime) přidáme až
                v další iteraci.
              </div>
            </div>

            <div style="display: grid; gap: 6px">
              <label style="font-size: 12px; opacity: 0.85"
                >TRUE branch → target node</label
              >
              <select
                v-model="selectedCondTrueTargetId"
                @change="applyConditionBranches()"
                style="
                  padding: 10px;
                  border-radius: 12px;
                  border: 1px solid rgba(255, 255, 255, 0.14);
                  background: rgba(0, 0, 0, 0.1);
                  color: inherit;
                "
              >
                <option value="">(none)</option>
                <option
                  v-for="o in branchTargetOptions"
                  :key="o.id"
                  :value="o.id"
                >
                  {{ o.label }}
                </option>
              </select>
            </div>

            <div style="display: grid; gap: 6px">
              <label style="font-size: 12px; opacity: 0.85"
                >FALSE branch → target node</label
              >
              <select
                v-model="selectedCondFalseTargetId"
                @change="applyConditionBranches()"
                style="
                  padding: 10px;
                  border-radius: 12px;
                  border: 1px solid rgba(255, 255, 255, 0.14);
                  background: rgba(0, 0, 0, 0.1);
                  color: inherit;
                "
              >
                <option value="">(none)</option>
                <option
                  v-for="o in branchTargetOptions"
                  :key="o.id + '_f'"
                  :value="o.id"
                >
                  {{ o.label }}
                </option>
              </select>
            </div>

            <div style="opacity: 0.7; font-size: 12px">
              Branch edges jsou uloženy v <code>edges</code> se štítky
              <b>TRUE</b>/<b>FALSE</b>.
            </div>
          </div>

          <details>
            <summary style="cursor: pointer; opacity: 0.9">Node JSON</summary>
            <pre
              style="
                white-space: pre-wrap;
                word-break: break-word;
                opacity: 0.9;
                margin-top: 8px;
              "
              >{{ selectedNode }}</pre
            >
          </details>
        </div>

        <details v-if="showRaw" style="margin-top: 12px">
          <summary style="cursor: pointer; opacity: 0.9">
            Raw Funnel JSON
          </summary>
          <pre
            style="
              white-space: pre-wrap;
              word-break: break-word;
              opacity: 0.9;
              margin-top: 8px;
            "
            >{{ item }}</pre
          >
        </details>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, onBeforeRouteLeave } from "vue-router";

import { VueFlow } from "@vue-flow/core";
import { Background } from "@vue-flow/background";
import { Controls } from "@vue-flow/controls";
import { MiniMap } from "@vue-flow/minimap";
import "@vue-flow/core/dist/style.css";
import { apiJson } from "@/api/httpClient.js";
import ENDPOINTS from "@/api/endpoints.js";
/* SSOT_FUNNEL_DETAIL_WIRED */

// TM_DEBOUNCE_HELPER_V1
function _tmDebounce(fn, wait = 600) {
  let t = null;
  return function (...args) {
    try {
      if (t) clearTimeout(t);
    } catch (_) {}
    t = setTimeout(() => {
      try {
        fn.apply(this, args);
      } catch (_) {}
    }, wait);
  };
}

// TM_DEBOUNCE_SAVE_V1 (used by deep watcher)
const _debounceSave = _tmDebounce(() => {
  try {
    if (isPublic?.value) return;
  } catch (_) {}
  try {
    if (typeof saveNow === "function") saveNow();
  } catch (_) {}
}, 700);

const route = useRoute();
const isPublic = computed(() => String(route?.path || "").startsWith("/f/"));

// In private route: /funnels/:id  -> id
// In public route:  /f/:slug     -> slug (we still call it "id" var, but it is raw param)
const id = computed(() => {
  const p = isPublic.value ? route?.params?.slug : route?.params?.id;
  return String(p || "").trim();
});

/* SSOT_FUNNEL_REFS_V2 */
const showRaw = ref(false);

const item = ref(null);

// TDZ fix: declare graph refs before any watch/usage
const nodes = ref([]);
const edges = ref([]);

const shareUrl = computed(() => {
  const origin =
    typeof window !== "undefined" && window.location && window.location.origin
      ? window.location.origin
      : "";

  // public route: share current URL
  if (isPublic.value) {
    try {
      return typeof window !== "undefined" &&
        window.location &&
        window.location.href
        ? String(window.location.href)
        : "";
    } catch (_) {
      return "";
    }
  }

  // private route: share only when published
  const it = item.value || null;
  const published = !!(
    it &&
    (it.publishedAt ||
      it?.publication?.publishedAt ||
      it.published === true ||
      it.isPublished === true)
  );
  if (!published) return "";

  const slug = String(it?.slug || "").trim();
  return slug ? origin + "/f/" + encodeURIComponent(slug) : "";
});

// TM_AUTOSAVE_CHIP_V1 computed (simple relative time)
const lastSavedText = computed(() => {
  try {
    const ts = Number(
      _lastSavedAt && _lastSavedAt.value ? _lastSavedAt.value : 0,
    );
    if (!ts || !Number.isFinite(ts)) return "";
    const diff = Math.max(0, Date.now() - ts);
    const sec = Math.round(diff / 1000);
    if (sec < 5) return "právě teď";
    if (sec < 60) return "před " + sec + " s";
    const min = Math.round(sec / 60);
    if (min < 60) return "před " + min + " min";
    const hr = Math.round(min / 60);
    if (hr < 24) return "před " + hr + " h";
    const d = Math.round(hr / 24);
    return "před " + d + " d";
  } catch (_) {
    return "";
  }
});

const loading = ref(false);
const error = ref("");
const saving = ref(false);
const saveError = ref("");
const dirty = ref(false);

// ---- autosave/guard (pro UX) ----
const _hydrating = ref(false);
const _lastSavedAt = ref(0);
let _autosaveTimer = null;

// ---- undo/redo history ----
const _hist = ref([]);
const _histIdx = ref(-1);
let _histTimer = null;
const _HIST_MAX = 60;

function _cloneDeep(v) {
  try {
    return JSON.parse(JSON.stringify(v));
  } catch (_) {
    return null;
  }
}

function _histPushNow() {
  try {
    if (isPublic.value) return;
    if (_hydrating.value) return;
    const snap = {
      nodes: _cloneDeep(nodes.value),
      edges: _cloneDeep(edges.value),
    };
    if (!snap.nodes || !snap.edges) return;

    // truncate redo tail if any
    const arr = Array.isArray(_hist.value) ? _hist.value : [];
    const idx = Number(_histIdx.value || 0);
    const trimmed = arr.slice(0, idx + 1);

    trimmed.push(snap);

    // cap
    while (trimmed.length > _HIST_MAX) trimmed.shift();

    _hist.value = trimmed;
    _histIdx.value = trimmed.length - 1;
  } catch (_) {}
}

function _scheduleHistory() {
  if (isPublic.value) return;
  if (_hydrating.value) return;
  if (_histTimer) {
    try {
      clearTimeout(_histTimer);
    } catch (_) {}
  }
  _histTimer = setTimeout(() => {
    _histTimer = null;
    _histPushNow();
  }, 250);
}

function undo() {
  try {
    if (isPublic.value) return;
    const idx = Number(_histIdx.value || 0);
    if (idx <= 0) return;

    _hydrating.value = true;
    const snap = _hist.value[idx - 1];
    if (!snap) {
      _hydrating.value = false;
      return;
    }

    nodes.value = Array.isArray(snap.nodes) ? snap.nodes : [];
    edges.value = Array.isArray(snap.edges) ? snap.edges : [];
    _histIdx.value = idx - 1;

    _scheduleHistory();

    dirty.value = true;
    _scheduleAutosave();
    setTimeout(() => {
      _hydrating.value = false;
    }, 0);
  } catch (_) {}
}

function redo() {
  try {
    if (isPublic.value) return;
    const idx = Number(_histIdx.value || 0);
    const arr = Array.isArray(_hist.value) ? _hist.value : [];
    if (idx >= arr.length - 1) return;

    _hydrating.value = true;
    const snap = arr[idx + 1];
    if (!snap) {
      _hydrating.value = false;
      return;
    }

    nodes.value = Array.isArray(snap.nodes) ? snap.nodes : [];
    edges.value = Array.isArray(snap.edges) ? snap.edges : [];
    _histIdx.value = idx + 1;

    _scheduleHistory();

    dirty.value = true;
    _scheduleAutosave();
    setTimeout(() => {
      _hydrating.value = false;
    }, 0);
  } catch (_) {}
}

function _keyUndoRedo(e) {
  try {
    if (isPublic.value) return;
    const key = String(e.key || "").toLowerCase();
    const meta = !!e.metaKey;
    const ctrl = !!e.ctrlKey;
    const shift = !!e.shiftKey;
    const mod = meta || ctrl;

    if (!mod) return;

    // cmd/ctrl+z (undo)
    if (key === "z" && !shift) {
      e.preventDefault();
      undo();
      return;
    }

    // TM_SAVE_NOW_HOTKEY_V1
    function _keySaveNow(e) {
      try {
        if (!e) return;
        if (isPublic.value) return;
        const k = String(e.key || "").toLowerCase();
        const isS = k === "s";
        const meta = !!e.metaKey;
        const ctrl = !!e.ctrlKey;
        if (!(isS && (meta || ctrl))) return;

        // don't hijack text inputs
        const t = e.target;
        const tag = String(t && t.tagName ? t.tagName : "").toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select") return;
        if (t && t.isContentEditable) return;

        e.preventDefault();
        if (saving.value) return;
        if (busy.value) return;

        // save even if not dirty (no-op is fine)
        saveNow();
      } catch (_) {}
    }

    // cmd/ctrl+shift+z (redo)
    if (key === "z" && shift) {
      e.preventDefault();
      redo();
      return;
    }
    // ctrl+y (redo)
    if (key === "y") {
      e.preventDefault();
      redo();
      return;
    }
  } catch (_) {}
}

function _beforeUnloadGuard(e) {
  // TM_BEFOREUNLOAD_GUARD_LOGIC_V2
  try {
    if (isPublic?.value) return;
  } catch (_) {}

  try {
    if (isPublic.value) return;
    if (!dirty.value) return;
    e.preventDefault();
    e.returnValue = "";
    return "";
  } catch (_) {}
}

function _scheduleAutosave() {
  if (isPublic.value) return;
  if (_hydrating.value) return;
  if (loading.value) return;
  if (saving.value) return;
  if (busy.value) return;

  if (_autosaveTimer) {
    try {
      clearTimeout(_autosaveTimer);
    } catch (_) {}
  }
  _autosaveTimer = setTimeout(async () => {
    _autosaveTimer = null;
    if (isPublic.value) return;
    if (!dirty.value) return;
    try {
      await saveNow();
      _lastSavedAt.value = Date.now();
    } catch (_) {}
  }, 900);
}

watch(
  [nodes, edges],
  () => {
    if (isPublic.value) return;
    if (_hydrating.value) return;
    if (loading.value) return;
    _scheduleHistory();

    dirty.value = true;
    _scheduleAutosave();
  },
  { deep: true },
);

const busy = ref(false);
const vueFlowReady = ref(true); // TM_VUEFLOW_READY_V2
const selectedNodeId = ref("");
const _ALLOWED_MODES = new Set(["novice", "medium", "expert", "builder"]);

function _normMode(v) {
  const s = String(v || "")
    .toLowerCase()
    .trim();
  return _ALLOWED_MODES.has(s) ? s : "";
}

function _fromRoute() {
  try {
    return _normMode(route?.query?.mode);
  } catch {
    return "";
  }
}

function _fromStorage() {
  try {
    if (!window?.localStorage) return "";
    return _normMode(localStorage.getItem("tm_funnel_mode"));
  } catch {
    return "";
  }
}

function _persistable(m) {
  return ["novice", "medium", "expert"].includes(_normMode(m));
}

const mode = ref(_fromRoute() || _fromStorage() || "novice");

watch(
  () => route?.query?.mode,
  () => {
    const m = _fromRoute();
    if (m && m !== mode.value) mode.value = m;
  },
);
watch(
  edges,
  () => {
    dirty.value = true;
    _debounceSave();
  },
  { deep: true },
);
const selectedNode = computed(() => {
  const id = String(selectedNodeId.value || "");
  const arr = Array.isArray(nodes.value) ? nodes.value : [];
  return arr.find((n) => String(n?.id || "") === id) || null;
});

const selectedNodeLabel = ref("");
const selectedNodeDesc = ref("");
const selectedNodeActionUrl = ref("");
const selectedNodeConditions = ref([]);
const selectedCondTrueTargetId = ref("");
const selectedCondFalseTargetId = ref("");
const branchTargetOptions = computed(() => {
  const sid = String(selectedNodeId.value || "");
  const arr = Array.isArray(nodes.value) ? nodes.value : [];
  return arr
    .filter((n) => String(n?.id || "") && String(n?.id || "") !== sid)
    .map((n) => ({
      id: String(n.id),
      label: String(n?.data?.label || n?.data?.kind || n?.type || n.id),
    }));
});

const selectedNodeKind = computed(() => {
  const n = selectedNode.value || null;
  const k = String(n?.data?.kind || "")
    .toLowerCase()
    .trim();
  if (k) return k;
  const lbl = String(n?.data?.label || "").toLowerCase();
  if (lbl.includes("action")) return "action";
  if (lbl.includes("condition")) return "condition";
  if (lbl.includes("start")) return "start";
  if (lbl.includes("step")) return "step";
  return String(n?.type || "default");
});

watch(selectedNodeId, () => {
  if (String(selectedNodeKind.value || "") === "condition") {
    _readSelectedConditionStateFromNode();
  }
});

// TM_PUBLISHEDAT_TEXT_V2
const publishedAtText = computed(() => {
  const it = item.value || null;
  const pa = (it && (it.publishedAt || it?.publication?.publishedAt)) || null;
  if (!pa) return "";
  try {
    const d = new Date(pa);

    const isArchived = computed(() => {
      const it = item.value || {};
      const st = String(it.status || it.state || "").toLowerCase();
      return st === "archived";
    });
    if (String(d) === "Invalid Date") return String(pa);
    return d.toLocaleString("cs-CZ");
  } catch (_) {
    return String(pa);
  }
});

const isPublished = computed(() => {
  const it = item.value || null;
  if (!it) return false;
  const pa = it.publishedAt || it?.publication?.publishedAt;
  if (pa) return true;
  if (it.published === true || it.isPublished === true) return true;
  const st = String(it.status || it.state || "").toLowerCase();
  if (st === "published") return true;
  return false;
});

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const r = await apiJson(
      isPublic.value
        ? ENDPOINTS.funnels.publicBySlug(id.value)
        : ENDPOINTS.funnels.byId(id.value),
    );
    // TM_LOAD_SHAPE_NORMALIZE_V2
    const it =
      (r && (r.item ?? r.data?.item ?? r.data?.data?.item ?? r.data ?? r)) ||
      null;
    item.value = it && (it.item ?? it);

    // TM_PUBLISHEDAT_NORMALIZE_V2
    try {
      const cur = item.value || null;
      const pub =
        cur && cur.publication && typeof cur.publication === "object"
          ? cur.publication
          : null;
      const pubAt = pub && pub.publishedAt ? pub.publishedAt : null;
      const unpubAt = pub && pub.unpublishedAt ? pub.unpublishedAt : null;
      if (unpubAt) {
        if (cur && cur.publishedAt) item.value = { ...cur, publishedAt: null };
      } else if (pubAt) {
        if (cur && !cur.publishedAt)
          item.value = { ...cur, publishedAt: pubAt };
      }
    } catch (_) {
      /* noop */
    }
    hydrateGraphFromItem();
  } catch (e) {
    error.value = e?.message || "Nepodařilo se načíst funnel.";
  } finally {
    loading.value = false;
  }
}

async function toggleArchive() {
  if (loading.value) return;
  error.value = "";
  try {
    const base = ENDPOINTS.funnels.byId(id.value);
    const url = base + (isArchived.value ? "/unarchive" : "/archive");
    await apiJson(url, { method: "POST" });
    await load();
  } catch (e) {
    error.value = e?.message || "Archive/unarchive selhal.";
  }
}

async function deleteFunnel() {
  if (loading.value) return;
  error.value = "";
  if (!confirm("Opravdu smazat funnel?")) return;
  try {
    const base = ENDPOINTS.funnels.byId(id.value);
    await apiJson(base, { method: "DELETE" });
    try {
      router.push("/funnels");
    } catch (e) {}
  } catch (e) {
    error.value = e?.message || "Smazání selhalo.";
  }
}

async function publish() {
  if (isPublic.value) return;

  // TM_PUBLISH_CONFIRM_V1
  try {
    const msg = dirty.value
      ? "Publikovat? (máš nepublikované změny)"
      : "Publikovat tento funnel?";
    if (!window.confirm(msg)) return;
  } catch (_) {
    /* noop */
  }

  busy.value = true;
  error.value = "";
  try {
    await apiJson(ENDPOINTS.funnels.publish(id.value), { method: "POST" });
    await load();
  } catch (e) {
    error.value = e?.message || "Publish selhal.";
  } finally {
    busy.value = false;
  }
}
async function unpublish() {
  if (isPublic.value) return;

  // TM_PUBLISH_CONFIRM_V1
  try {
    const msg = "Zrušit publikaci? Public link přestane fungovat.";
    if (!window.confirm(msg)) return;
  } catch (_) {
    /* noop */
  }

  function goToFinalize() {
    if (!id.value) return;
    router
      .push({
        path: "/creator-studio/finalize",
        query: {
          editor: "funnel",
          sourceProjectId: String(id.value || ""),
          editPath: `/funnels/${encodeURIComponent(String(id.value || ""))}?mode=builder`,
        },
      })
      .catch(() => {});
  }

  busy.value = true;
  error.value = "";
  try {
    await apiJson(ENDPOINTS.funnels.unpublish(id.value), { method: "POST" });
    await load();
  } catch (e) {
    error.value = e?.message || "Unpublish selhal.";
  } finally {
    busy.value = false;
  }
}

// TM_FUNNEL_PUBLIC_LINK_UI_V3
function _publicUrl() {
  try {
    const slug = item.value && item.value.slug ? String(item.value.slug) : "";
    if (!slug) return "";
    return window.location.origin + "/f/" + encodeURIComponent(slug);
  } catch (_) {
    return "";
  }
}

async function copyPublicLink() {
  if (isPublic.value) return;
  const url = _publicUrl();
  if (!url) {
    error.value = "Chybí slug – publikuj funnel, aby vznikl public link.";
    return;
  }
  try {
    if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
    } else {
      const ta = document.createElement("textarea");
      ta.value = url;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
  } catch (e) {
    error.value = "Nepodařilo se zkopírovat odkaz.";
  }
}

function openPublicLink() {
  if (isPublic.value) return;
  const url = _publicUrl();
  if (!url) {
    error.value = "Chybí slug – publikuj funnel, aby vznikl public link.";
    return;
  }
  try {
    window.open(url, "_blank", "noopener,noreferrer");
  } catch (_) {}
}

async function saveNow() {
  if (isPublic.value) return;

  if (saving.value) return;
  saving.value = true;
  saveError.value = "";
  try {
    const payload = {
      title: item.value?.title || item.value?.name || "",
      nodes: (nodes.value || []).map((n) => ({
        id: n.id,
        type: n.type,
        position: n.position,
        data: n.data,
      })),
      edges: (edges.value || []).map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: e.type,
        label: e.label,
      })),
      meta: {
        ...(item.value?.meta || {}),
        mode: String(mode.value || "novice"),
      },
    };
    const res = await apiJson(ENDPOINTS.funnels.byId(id.value), {
      method: "PUT",
      body: payload,
    });
    // TM_SAVE_SHAPE_NORMALIZE_V1
    const it =
      (res &&
        (res.item ??
          res.data?.item ??
          res.data?.data?.item ??
          res.data ??
          res)) ||
      null;
    const real = it && (it.item ?? it);
    if (real) item.value = real;

    // TM_PUBLISHEDAT_NORMALIZE_V2
    try {
      const cur = item.value || null;
      const pub =
        cur && cur.publication && typeof cur.publication === "object"
          ? cur.publication
          : null;
      const pubAt = pub && pub.publishedAt ? pub.publishedAt : null;
      const unpubAt = pub && pub.unpublishedAt ? pub.unpublishedAt : null;
      if (unpubAt) {
        if (cur && cur.publishedAt) item.value = { ...cur, publishedAt: null };
      } else if (pubAt) {
        if (cur && !cur.publishedAt)
          item.value = { ...cur, publishedAt: pubAt };
      }
    } catch (_) {
      /* noop */
    }
    dirty.value = false;
    // TM_SAVE_NOW_HOTKEY_V1 lastSavedAt
    try {
      if (_lastSavedAt && _lastSavedAt.value !== undefined)
        _lastSavedAt.value = Date.now();
    } catch (_) {}
  } catch (e) {
    saveError.value = e?.message || "Save failed.";
  } finally {
    saving.value = false;
  }
}

function hydrateGraphFromItem() {
  _hydrating.value = true;
  const it = item.value || null;
  const nn = Array.isArray(it?.nodes) ? it.nodes : [];
  const ee = Array.isArray(it?.edges) ? it.edges : [];
  nodes.value = nn.map((n, i) => ({
    id: String(n?.id || n?._id || "n_" + i),
    position: n?.position || { x: 100 + i * 30, y: 80 + i * 30 },
    type: n?.type || "default",
    data: n?.data || { label: n?.data?.label || n?.label || n?.type || "node" },
  }));
  edges.value = ee.map((e, i) => ({
    id: String(e?.id || e?._id || "e_" + i),
    source: String(e?.source || ""),
    target: String(e?.target || ""),
    type: e?.type || "default",
    label: e?.label,
  }));
  dirty.value = false;
  selectedNodeId.value = "";
  selectedNodeLabel.value = "";
  selectedNodeDesc.value = "";
  selectedNodeActionUrl.value = "";

  // allow VueFlow v-model to settle without triggering dirty/autosave
  setTimeout(() => {
    _hydrating.value = false;
  }, 0);
}

function persistMode() {
  try {
    if (_persistable(mode.value))
      localStorage.setItem("tm_funnel_mode", String(mode.value || "novice"));
  } catch (_) {}
}

/* TM_FUNNEL_MODE_FLAGS_V1 */
const isNovice = computed(() => String(mode.value || "novice") === "novice");
const isMedium = computed(() => String(mode.value || "novice") === "medium");
const isExpert = computed(() => String(mode.value || "novice") === "expert");
function toggleRaw() {
  showRaw.value = !showRaw.value;
}
function addNode(kind) {
  if (isPublic.value) return;

  const ts = Date.now();
  const id = "node_" + ts + "_" + Math.random().toString(16).slice(2);
  const base = {
    id,
    position: {
      x: 120 + Math.round(Math.random() * 120),
      y: 120 + Math.round(Math.random() * 120),
    },
    data: {
      kind: String(kind || "").toLowerCase(),
      label: kind.toUpperCase(),
      description: "",
      ...(String(kind || "") === "condition" ? { conditions: [] } : {}),
    },
  };
  const type = kind === "condition" ? "default" : "default";
  nodes.value = [
    ...(nodes.value || []),
    { ...base, type, data: { ...base.data, kind } },
  ];
  dirty.value = true;
  selectedNodeId.value = id;
  selectedNodeLabel.value = String(kind.toUpperCase());
}
function onConnect(params) {
  if (isPublic.value) return;

  const e = {
    id: "edge_" + Date.now() + "_" + Math.random().toString(16).slice(2),
    source: String(params?.source || ""),
    target: String(params?.target || ""),
  };
  edges.value = [...(edges.value || []), e];
  dirty.value = true;
}

function onNodeClick(_evt, node) {
  const id = String(node?.id || "");
  selectedNodeId.value = id;
  selectedNodeLabel.value = String(node?.data?.label || "");
  selectedNodeDesc.value = String(
    node?.data?.description || node?.data?.desc || "",
  );
  selectedNodeActionUrl.value = String(
    node?.data?.url || node?.data?.actionUrl || "",
  );
  if (String(selectedNodeKind.value || "") === "condition") {
    _readSelectedConditionStateFromNode();
  } else {
    selectedNodeConditions.value = [];
    selectedCondTrueTargetId.value = "";
    selectedCondFalseTargetId.value = "";
  }
}
function updateSelectedNodeData(patch) {
  const sid = String(selectedNodeId.value || "");
  if (!sid) return;
  const p = patch && typeof patch === "object" ? patch : {};
  nodes.value = (nodes.value || []).map((n) => {
    if (String(n?.id || "") !== sid) return n;
    const data = n && n.data && typeof n.data === "object" ? n.data : {};
    return { ...n, data: { ...data, ...p } };
  });
  dirty.value = true;
}

function applySelectedLabel() {
  updateSelectedNodeData({ label: String(selectedNodeLabel.value || "") });
}

function applySelectedDesc() {
  updateSelectedNodeData({ description: String(selectedNodeDesc.value || "") });
}

function applySelectedActionUrl() {
  updateSelectedNodeData({ url: String(selectedNodeActionUrl.value || "") });
}

function _readSelectedConditionStateFromNode() {
  const n = selectedNode.value || null;
  const data = n && n.data && typeof n.data === "object" ? n.data : {};
  const cc = Array.isArray(data.conditions) ? data.conditions : [];
  selectedNodeConditions.value = cc.map((r) => ({
    field: String(r?.field || ""),
    op: String(r?.op || "eq"),
    value: String(r?.value ?? ""),
  }));

  // branches are represented as edges with label TRUE/FALSE and source=selectedNodeId
  const sid = String(selectedNodeId.value || "");
  const ee = Array.isArray(edges.value) ? edges.value : [];
  const t = ee.find(
    (e) =>
      String(e?.source || "") === sid &&
      String(e?.label || "").toUpperCase() === "TRUE",
  );
  const f = ee.find(
    (e) =>
      String(e?.source || "") === sid &&
      String(e?.label || "").toUpperCase() === "FALSE",
  );
  selectedCondTrueTargetId.value = String(t?.target || "");
  selectedCondFalseTargetId.value = String(f?.target || "");
}

function applySelectedConditions() {
  const arr = Array.isArray(selectedNodeConditions.value)
    ? selectedNodeConditions.value
    : [];
  const cleaned = arr.map((r) => ({
    field: String(r?.field || "").trim(),
    op: String(r?.op || "eq").trim(),
    value: String(r?.value ?? ""),
  }));
  updateSelectedNodeData({ conditions: cleaned });
}

function addConditionRule() {
  const arr = Array.isArray(selectedNodeConditions.value)
    ? selectedNodeConditions.value
    : [];
  arr.push({ field: "", op: "eq", value: "" });
  selectedNodeConditions.value = arr;
  applySelectedConditions();
}

function removeConditionRule(idx) {
  const arr = Array.isArray(selectedNodeConditions.value)
    ? selectedNodeConditions.value
    : [];
  const i = Number(idx);
  if (!Number.isFinite(i)) return;
  selectedNodeConditions.value = arr.filter((_, k) => k !== i);
  applySelectedConditions();
}

function _upsertBranch(label, targetId) {
  const sid = String(selectedNodeId.value || "");
  if (!sid) return;

  const L = String(label || "").toUpperCase();
  const tgt = String(targetId || "");

  const ee = Array.isArray(edges.value) ? edges.value : [];
  // remove existing branch edges for this label from this source
  const kept = ee.filter(
    (e) =>
      !(
        String(e?.source || "") === sid &&
        String(e?.label || "").toUpperCase() === L
      ),
  );

  if (tgt) {
    const id = "edge_" + Date.now() + "_" + Math.random().toString(16).slice(2);
    kept.push({ id, source: sid, target: tgt, type: "default", label: L });
  }
  edges.value = kept;
  dirty.value = true;
}

function applyConditionBranches() {
  if (String(selectedNodeKind.value || "") !== "condition") return;
  _upsertBranch("TRUE", String(selectedCondTrueTargetId.value || ""));
  _upsertBranch("FALSE", String(selectedCondFalseTargetId.value || ""));
}
function deleteSelected() {
  const id = String(selectedNodeId.value || "");
  if (!id) return;
  nodes.value = (nodes.value || []).filter((n) => String(n?.id || "") !== id);
  edges.value = (edges.value || []).filter(
    (e) => String(e?.source || "") !== id && String(e?.target || "") !== id,
  );
  selectedNodeId.value = "";
  selectedNodeLabel.value = "";
  dirty.value = true;
}

async function save() {
  busy.value = true;
  error.value = "";
  try {
    persistMode();
    const payload = {
      nodes: (nodes.value || []).map((n) => ({
        id: n.id,
        type: n.type,
        position: n.position,
        data: n.data,
      })),
      edges: (edges.value || []).map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: e.type,
        label: e.label,
      })),
      meta: {
        ...(item.value?.meta || {}),
        mode: String(mode.value || "novice"),
      },
    };
    // optimistic attach
    item.value = { ...(item.value || {}), ...payload };
    await apiJson(ENDPOINTS.funnels.byId(id.value), {
      method: "PUT",
      body: payload,
    });
    await load();
    dirty.value = false;
  } catch (e) {
    error.value = e?.message || "Save selhal.";
  } finally {
    busy.value = false;
  }
}

watch(mode, () => {
  try {
    if (_persistable(mode.value))
      localStorage.setItem("tm_funnel_mode", String(mode.value || "novice"));
  } catch (_) {}
});

// TM_FUNNEL_LEAVE_MODAL_V4
const leaveModal = ref({ open: false, next: null, busy: false });

function _closeLeaveModal() {
  try {
    leaveModal.value = { open: false, next: null, busy: false };
  } catch (_) {}
}

async function _leaveSaveAndGo() {
  try {
    if (!leaveModal.value || !leaveModal.value.open) return;
    if (leaveModal.value.busy) return;
    leaveModal.value.busy = true;

    await saveNow();
    try {
      dirty.value = false;
    } catch (_) {}

    const n = leaveModal.value.next;
    _closeLeaveModal();
    if (typeof n === "function") n();
  } catch (_) {
    try {
      leaveModal.value.busy = false;
    } catch (_) {}
  }
}

function _leaveDiscardAndGo() {
  try {
    const n = leaveModal.value.next;
    _closeLeaveModal();
    if (typeof n === "function") n();
  } catch (_) {}
}

onBeforeRouteLeave((to, from, next) => {
  try {
    if (isPublic.value) return next();
    if (!dirty.value) return next();
    leaveModal.value = { open: true, next, busy: false };
    return;
  } catch (_) {
    return next();
  }
});

onMounted(() => {
  // TM_VUEFLOW_READY_V1
  try {
    vueFlowReady.value = true;
  } catch (_) {}

  // TM_BEFOREUNLOAD_PUBLIC_GUARD_V2
  try {
    if (!isPublic?.value)
      window.addEventListener("beforeunload", _beforeUnloadGuard);
  } catch (_) {}
  try {
    window.addEventListener("keydown", _keyUndoRedo);
  } catch (_) {}

  try {
    window.addEventListener("keydown", _keySaveNow);
  } catch (_) {}
  load();
});

onUnmounted(() => {
  try {
    window.removeEventListener("beforeunload", _beforeUnloadGuard);
  } catch (_) {}
  try {
    window.removeEventListener("keydown", _keyUndoRedo);
  } catch (_) {}

  try {
    window.removeEventListener("keydown", _keySaveNow);
  } catch (_) {}
});
</script>

<style scoped>
.tm-chip {
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.06);
  color: inherit;
  cursor: pointer;
  font-size: 12px;
}
.tm-chip--active {
  background: rgba(99, 102, 241, 0.22);
  border-color: rgba(99, 102, 241, 0.35);
}

/* TM_FUNNEL_LEAVE_MODAL_V5 (CSS match FreeSettings modal) */
.tm-modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(2, 6, 23, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 60;
  backdrop-filter: blur(6px);
}
.tm-modal {
  width: 100%;
  max-width: 520px;
  margin: 0 1rem;
}
.tm-modal-card {
  background: rgba(15, 23, 42, 0.98);
  border-radius: 1.1rem;
  border: 1px solid rgba(148, 163, 184, 0.55);
  padding: 1.1rem 1.15rem;
  box-shadow: 0 22px 60px rgba(0, 0, 0, 0.55);
}
.tm-modal-title {
  margin: 0 0 0.35rem;
  font-size: 1.1rem;
  font-weight: 800;
}
.tm-modal-body p {
  margin: 0 0 0.45rem;
  color: #cbd5f5;
  font-size: 0.88rem;
}
.tm-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

/* TM_FUNNEL_VUEFLOW_PANELS_Z_V1 */
.tm-funnel-layout3 {
  align-items: start;
}

.tm-funnel-panel {
  position: relative;
  z-index: 10; /* panels above canvas */
  overflow: hidden; /* stop inner stuff bleeding out */
}

.tm-funnel-canvas {
  position: relative;
  z-index: 1;
  overflow: hidden; /* CLIP VueFlow (nodes/edges) */
  border-radius: 14px;
}

/* TM_FUNNEL_DESIGN_ONLY_V1 */

/* TM_FUNNEL_TOPBAR_LUX_V1 */
/* TM_FUNNEL_TOPBAR_STICKY_CSS_V1 */
/* TM_FUNNEL_INSPECTOR_STICKY_CSS_V1 */
.tm-funnel-inspector-head {
  position: sticky;
  top: 8px;
  z-index: 35;
  padding: 8px 10px;
  margin-bottom: 10px;
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(2, 6, 23, 0.22);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}
.tm-funnel-inspector-head__title {
  font-weight: 800;
  font-size: 12px;
  letter-spacing: 0.2px;
  opacity: 0.92;
}

.tm-funnel-topbar-sticky {
  position: sticky;
  top: 8px;
  z-index: 40;
  padding: 6px;
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.18);
  background: rgba(2, 6, 23, 0.3);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
}
.tm-funnel-topbar-sticky:empty {
  display: none;
}

.tm-funnel-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.26);
  background: rgba(2, 6, 23, 0.3);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
  font-size: 12px;
  line-height: 1.1;
  white-space: nowrap;
  opacity: 0.96;
}
.tm-funnel-chip--publish {
  background: linear-gradient(
    180deg,
    rgba(15, 23, 42, 0.55),
    rgba(2, 6, 23, 0.3)
  );
  border-color: rgba(148, 163, 184, 0.3);
}
.tm-funnel-chip--history {
  background: rgba(2, 6, 23, 0.28);
}

.tm-funnel-chip-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(148, 163, 184, 0.1);
  opacity: 0.95;
}
.tm-funnel-chip-badge--danger {
  border-color: rgba(244, 63, 94, 0.38);
  background: rgba(244, 63, 94, 0.14);
  color: rgba(255, 228, 230, 0.92);
}

.tm-funnel-layout3 .btn.ghost.sm {
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(2, 6, 23, 0.22);
  color: rgba(226, 232, 240, 0.94);
  padding: 6px 10px;
  line-height: 1.1;
  transition:
    transform 0.06s ease,
    background 0.15s ease,
    border-color 0.15s ease,
    box-shadow 0.15s ease;
  cursor: pointer;
}
.tm-funnel-layout3 .btn.ghost.sm:hover {
  background: rgba(15, 23, 42, 0.55);
  border-color: rgba(56, 189, 248, 0.28);
  box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.1);
}
.tm-funnel-layout3 .btn.ghost.sm:active {
  transform: translateY(1px);
}
.tm-funnel-layout3 .btn.ghost.sm:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.tm-funnel-panel input:-webkit-autofill,
.tm-funnel-panel input:-webkit-autofill:hover,
.tm-funnel-panel input:-webkit-autofill:focus,
.tm-funnel-panel textarea:-webkit-autofill,
.tm-funnel-panel textarea:-webkit-autofill:hover,
.tm-funnel-panel textarea:-webkit-autofill:focus,
.tm-funnel-panel select:-webkit-autofill,
.tm-funnel-panel select:-webkit-autofill:hover,
.tm-funnel-panel select:-webkit-autofill:focus {
  -webkit-text-fill-color: rgba(226, 232, 240, 0.96) !important;
  transition: background-color 99999s ease-in-out 0s !important;
  box-shadow: 0 0 0px 1000px rgba(2, 6, 23, 0.45) inset !important;
  caret-color: rgba(226, 232, 240, 0.96) !important;
}

/* ---- Trezzo Funnel Editor: luxury dark skin ---- */
.tm-funnel-layout3 {
  /* keep your existing grid from template inline, just improve look */
  align-items: start;
}

/* panels */
.tm-funnel-panel {
  border: 1px solid rgba(148, 163, 184, 0.18);
  border-radius: 16px;
  background: linear-gradient(
    180deg,
    rgba(15, 23, 42, 0.62),
    rgba(2, 6, 23, 0.38)
  );
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(10px);
}

.tm-funnel-panel--left,
.tm-funnel-panel--right {
  padding: 12px;
}

/* canvas */
.tm-funnel-canvas {
  border: 1px solid rgba(148, 163, 184, 0.18);
  background:
    radial-gradient(
      1200px 600px at 20% 10%,
      rgba(56, 189, 248, 0.1),
      transparent 60%
    ),
    radial-gradient(
      900px 500px at 80% 20%,
      rgba(99, 102, 241, 0.1),
      transparent 55%
    ),
    rgba(2, 6, 23, 0.35);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.04),
    0 18px 55px rgba(0, 0, 0, 0.35);
}

.tm-btn--success {
  background: linear-gradient(135deg, #22c55e, #16a34a);
  border: none;
  color: white;
  font-weight: 600;
}

.tm-btn--success:hover {
  transform: translateY(-1px);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.25);
}

/* typography */
.tm-funnel-panel h1,
.tm-funnel-panel h2,
.tm-funnel-panel h3 {
  margin: 0;
}
.tm-funnel-panel * {
  color: rgba(226, 232, 240, 0.92);
}
.tm-funnel-panel small,
.tm-funnel-panel .muted {
  color: rgba(148, 163, 184, 0.85);
}

/* inputs: kill "yellow glow" / ugly focus */
.tm-funnel-panel input,
.tm-funnel-panel select,
.tm-funnel-panel textarea {
  width: 100%;
  outline: none;
  border-radius: 12px !important;
  border: 1px solid rgba(148, 163, 184, 0.22) !important;
  background: rgba(2, 6, 23, 0.45) !important;
  color: rgba(226, 232, 240, 0.96) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
}

.tm-funnel-panel input:focus,
.tm-funnel-panel select:focus,
.tm-funnel-panel textarea:focus {
  border-color: rgba(56, 189, 248, 0.5) !important;
  box-shadow:
    0 0 0 3px rgba(56, 189, 248, 0.16),
    inset 0 1px 0 rgba(255, 255, 255, 0.04);
}

/* buttons (covers your .btn ghost sm + inline buttons) */
.tm-funnel-panel button,
.tm-funnel-panel .btn {
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(15, 23, 42, 0.35);
  color: rgba(226, 232, 240, 0.95);
  padding: 8px 10px;
  transition:
    transform 0.06s ease,
    background 0.15s ease,
    border-color 0.15s ease;
  cursor: pointer;
}
.tm-funnel-panel button:hover,
.tm-funnel-panel .btn:hover {
  background: rgba(15, 23, 42, 0.55);
  border-color: rgba(56, 189, 248, 0.35);
}
.tm-funnel-panel button:active,
.tm-funnel-panel .btn:active {
  transform: translateY(1px);
}
.tm-funnel-panel button:disabled,
.tm-funnel-panel .btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

/* make primary actions pop if you use tm-btn classes */
.tm-btn.tm-btn-primary {
  border-color: rgba(56, 189, 248, 0.45);
  background: linear-gradient(
    180deg,
    rgba(56, 189, 248, 0.22),
    rgba(56, 189, 248, 0.1)
  );
}
.tm-btn.tm-btn-danger {
  border-color: rgba(244, 63, 94, 0.45);
  background: linear-gradient(
    180deg,
    rgba(244, 63, 94, 0.2),
    rgba(244, 63, 94, 0.08)
  );
}
.tm-btn.tm-btn-ghost {
  background: rgba(2, 6, 23, 0.25);
}

/* VueFlow: clean luxury styling */
.tm-funnel-canvas :deep(.vue-flow__node-default) {
  border-radius: 14px;
  border: 1px solid rgba(148, 163, 184, 0.26);
  background: rgba(15, 23, 42, 0.7);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
  color: rgba(226, 232, 240, 0.95);
}
.tm-funnel-canvas :deep(.vue-flow__node-default.selected) {
  border-color: rgba(56, 189, 248, 0.6);
  box-shadow:
    0 0 0 3px rgba(56, 189, 248, 0.18),
    0 12px 35px rgba(0, 0, 0, 0.4);
}
.tm-funnel-canvas :deep(.vue-flow__edge-path) {
  stroke: rgba(148, 163, 184, 0.75);
  stroke-width: 2;
}
.tm-funnel-canvas :deep(.vue-flow__edge.selected .vue-flow__edge-path) {
  stroke: rgba(56, 189, 248, 0.95);
}
.tm-funnel-canvas :deep(.vue-flow__controls) {
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(2, 6, 23, 0.55);
  backdrop-filter: blur(10px);
}
.tm-funnel-canvas :deep(.vue-flow__minimap) {
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(2, 6, 23, 0.55);
  backdrop-filter: blur(10px);
}

/* share row spacing */
.tm-funnel-share {
  margin-top: 10px;
}
</style>
