<script setup lang="ts">
import { computed, ref } from "vue";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Tag from "primevue/tag";
import FeatureZScoreChart from "@/components/charts/FeatureZScoreChart.vue";
import MIcon from "@/components/common/MIcon.vue";
import DfgGraphViewer from "@/components/graphs/DfgGraphViewer.vue";
import { useAnalyticsStore } from "@/stores/analytics";
import type { Granularity, StudentWindowEntry } from "@/types/api";
import {
  buildStudentDiagnosis,
  formatFeatureName,
  formatWindowShort,
  getClusterMeta,
  inferLearningStyle,
} from "@/utils/pedagogy";
import { buildComparisonGraph } from "@/utils/processModels";

const store = useAnalyticsStore();
const graphViewMode = ref<"compare" | "student" | "cluster">("compare");

const granularityOptions: { label: string; value: Granularity }[] = [
  { label: "Diaria", value: "daily" },
  { label: "Semanal", value: "weekly" },
  { label: "Mensual", value: "monthly" },
  { label: "Todo el curso", value: "course" },
];

const graphViewOptions = [
  { label: "Comparativa", value: "compare" },
  { label: "Solo estudiante", value: "student" },
  { label: "Patrón del grupo", value: "cluster" },
];

const courseOptions = computed(() =>
  store.courses.map((c) => ({ label: c.title || c.course_id, value: c.course_id })),
);

const studentOptions = computed(() =>
  store.students.map((s) => {
    const meta = getClusterMeta(s.latest_cluster_id);
    const changes = s.transition_count > 0 ? ` · ${s.transition_count} cambios` : "";
    return {
      label: `${s.student_id} (${meta.shortName}${changes})`,
      value: s.student_id,
    };
  }),
);

const orderedHistory = computed(() => store.studentTimeline?.history ?? []);

const reversedHistory = computed(() => [...orderedHistory.value].reverse());

const currentEntry = computed<StudentWindowEntry | null>(() => {
  const hist = orderedHistory.value;
  if (hist.length === 0) return null;
  return hist.find((h) => h.window_id === store.selectedWindowId) ?? hist[hist.length - 1];
});

const currentWindowCentroids = computed(() => {
  const wid = currentEntry.value?.window_id;
  if (!wid) return undefined;
  return store.evolution?.windows.find((w) => w.window_id === wid)?.centroids;
});

const currentClusterMeta = computed(() =>
  getClusterMeta(currentEntry.value?.cluster_id ?? 0, currentWindowCentroids.value),
);

const learningStyle = computed(() => {
  if (!currentEntry.value) return null;
  return inferLearningStyle(currentEntry.value, store.studentDfg);
});

const diagnosis = computed(() => {
  if (!currentEntry.value || !learningStyle.value) return null;
  return buildStudentDiagnosis(
    currentEntry.value,
    store.studentDfg,
    store.studentClusterDfg,
    learningStyle.value,
    currentClusterMeta.value.shortName,
  );
});

const comparisonGraph = computed(() =>
  buildComparisonGraph(store.studentDfg, store.studentClusterDfg),
);

const ringBackground = computed(() => {
  const pct = diagnosis.value?.alignmentPct ?? 0;
  const color = pct >= 70 ? "#28AD56" : pct >= 45 ? "#18529D" : "#D97706";
  return `conic-gradient(${color} ${pct * 3.6}deg, #E2E8F0 0deg)`;
});

function summarizeEntryActivities(entry: StudentWindowEntry): string {
  const f = entry.features ?? {};
  const total = Math.round(f.total_events ?? 0);
  const top = entry.top_contributing_features[0];
  if (!top) return `${total} interacciones registradas`;
  return `${total} interacciones · Destaca: ${formatFeatureName(top.feature)}`;
}

async function onCourseOrGranularityChange(): Promise<void> {
  await store.refreshRunData();
}

async function onStudentChange(): Promise<void> {
  await store.loadStudentDetail();
}

async function selectPeriod(windowId: string): Promise<void> {
  store.selectedWindowId = windowId;
  await store.loadStudentDetail();
}
</script>

<template>
  <div class="view-stack">
    <header class="page-header">
      <div class="page-title-block">
        <h1>Seguimiento y Diagnóstico de Estudiante</h1>
        <p>
          Vista microscópica: compara la trayectoria individual frente a su grupo e identifica su
          tendencia de aprendizaje.
        </p>
      </div>

      <div class="filter-group">
        <div class="filter-field">
          <span class="filter-label">Estudiante</span>
          <Select
            v-model="store.selectedStudentId"
            :options="studentOptions"
            option-label="label"
            option-value="value"
            filter
            placeholder="Buscar estudiante"
            @change="onStudentChange"
          />
        </div>
        <div class="filter-field">
          <span class="filter-label">Curso</span>
          <Select
            v-model="store.selectedCourseId"
            :options="courseOptions"
            option-label="label"
            option-value="value"
            placeholder="Curso"
            @change="onCourseOrGranularityChange"
          />
        </div>
        <div class="filter-field">
          <span class="filter-label">Temporalidad</span>
          <Select
            v-model="store.selectedGranularity"
            :options="granularityOptions"
            option-label="label"
            option-value="value"
            @change="onCourseOrGranularityChange"
          />
        </div>
      </div>
    </header>

    <div v-if="!currentEntry" class="surface-card">
      <div class="empty-note">
        <MIcon name="person_search" :size="30" />
        <span>Selecciona un estudiante para consultar su seguimiento y ruta individual.</span>
      </div>
    </div>

    <template v-else>
      <section class="student-hero">
        <div>
          <div class="filter-label">Grupo Actual</div>
          <div class="hero-group-title" :style="{ color: currentClusterMeta.color }">
            {{ currentClusterMeta.fullLabel }}
          </div>
          <p class="hero-sub">
            Periodo mostrado:
            <strong>{{ formatWindowShort(currentEntry.window_id, currentEntry.window_start) }}</strong>
            <template
              v-if="
                currentEntry.transition_detected &&
                currentEntry.previous_cluster_id !== null &&
                currentEntry.previous_cluster_id !== undefined
              "
            >
              · Cambió desde {{ getClusterMeta(currentEntry.previous_cluster_id).shortName }}
            </template>
          </p>
        </div>

        <div class="alignment-ring-wrap">
          <div class="alignment-ring" :style="{ background: ringBackground }">
            <div class="alignment-ring-inner">{{ diagnosis?.alignmentPct ?? 0 }}%</div>
          </div>
          <div>
            <div style="font-size: 0.85rem; font-weight: 700">Alineación con su grupo</div>
            <div class="hero-sub">{{ diagnosis?.headline }}</div>
          </div>
        </div>

        <div>
          <div class="filter-label" style="margin-bottom: 0.4rem">
            Evolución en el tiempo (haz clic para cambiar de periodo)
          </div>
          <div class="evolution-pills">
            <template v-for="(item, idx) in orderedHistory" :key="item.window_id">
              <button
                type="button"
                class="window-pill-btn"
                :class="{ active: item.window_id === currentEntry.window_id }"
                @click="selectPeriod(item.window_id)"
              >
                <span style="font-weight: 700">
                  {{ getClusterMeta(item.cluster_id).shortName }}
                </span>
                <span style="opacity: 0.85">
                  {{ formatWindowShort(item.window_id, item.window_start) }}
                </span>
              </button>
              <MIcon
                v-if="idx < orderedHistory.length - 1"
                name="arrow_forward"
                :size="15"
                style="color: #94a3b8"
              />
            </template>
          </div>
        </div>
      </section>

      <section class="micro-grid">
        <div class="surface-card">
          <div class="card-head">
            <div>
              <h2 class="card-title">
                <MIcon name="history" :size="20" style="color: #18529d" />
                <span>Línea de Tiempo</span>
              </h2>
              <p class="card-subtitle">Actividad resumida por periodo.</p>
            </div>
          </div>

          <div class="timeline-list">
            <div
              v-for="item in reversedHistory"
              :key="item.window_id"
              class="timeline-item"
              :class="{ active: item.window_id === currentEntry.window_id }"
              @click="selectPeriod(item.window_id)"
            >
              <div class="timeline-rail">
                <span
                  class="timeline-icon"
                  :style="{ backgroundColor: getClusterMeta(item.cluster_id).color }"
                >
                  <MIcon
                    :name="item.transition_detected ? 'swap_horiz' : 'check'"
                    :size="16"
                  />
                </span>
                <span class="timeline-line" />
              </div>

              <div class="timeline-body">
                <div class="timeline-title">
                  {{ formatWindowShort(item.window_id, item.window_start) }} ·
                  {{ getClusterMeta(item.cluster_id).shortName }}
                </div>
                <div class="timeline-meta">{{ summarizeEntryActivities(item) }}</div>
                <div
                  v-if="
                    item.transition_detected &&
                    item.previous_cluster_id !== null &&
                    item.previous_cluster_id !== undefined
                  "
                >
                  <Tag
                    severity="warn"
                    :value="`Cambió desde ${getClusterMeta(item.previous_cluster_id).shortName}`"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="surface-card">
          <div class="card-head">
            <div>
              <h2 class="card-title">
                <MIcon name="compare_arrows" :size="20" style="color: #28ad56" />
                <span>Ruta del Estudiante vs. Patrón del Grupo</span>
              </h2>
              <p class="card-subtitle">
                Detecta pasos habituales del grupo que el estudiante omitió o rutas propias.
              </p>
            </div>
            <SelectButton
              v-model="graphViewMode"
              :options="graphViewOptions"
              option-label="label"
              option-value="value"
              size="small"
            />
          </div>

          <DfgGraphViewer
            v-if="graphViewMode === 'compare'"
            :comparison="comparisonGraph"
            :height-px="430"
          />
          <DfgGraphViewer
            v-else-if="graphViewMode === 'student'"
            :graph="store.studentDfg"
            metric-mode="freq"
            :height-px="430"
          />
          <DfgGraphViewer
            v-else
            :graph="store.studentClusterDfg"
            metric-mode="support"
            :height-px="430"
          />
        </div>

        <div class="surface-card">
          <h2 class="card-title">
            <MIcon name="psychology" :size="20" style="color: #18529d" />
            <span>Diagnóstico y Estilo de Aprendizaje</span>
          </h2>

          <div
            v-if="learningStyle"
            class="learning-style-box"
            :style="{ backgroundColor: learningStyle.softBg, borderColor: `${learningStyle.color}44` }"
          >
            <div class="style-header">
              <span class="style-badge" :style="{ color: learningStyle.color }">
                <MIcon :name="learningStyle.icon" :size="19" />
                <span>Estilo: {{ learningStyle.label }}</span>
              </span>
              <span class="meta-pill">Evidencia {{ learningStyle.confidencePct }}%</span>
            </div>
            <p style="margin: 0; font-size: 0.82rem; line-height: 1.4">
              {{ learningStyle.summary }}
            </p>
            <ul class="style-evidence-list">
              <li v-for="ev in learningStyle.evidences.slice(0, 3)" :key="ev">{{ ev }}</li>
            </ul>
            <p class="style-disclaimer">{{ learningStyle.disclaimer }}</p>
          </div>

          <div v-if="diagnosis">
            <div style="font-size: 0.84rem; font-weight: 700; margin-bottom: 0.25rem">
              Resumen de trayectoria
            </div>
            <p style="margin: 0; font-size: 0.83rem; line-height: 1.45; color: #334155">
              {{ diagnosis.narrative }}
            </p>
          </div>

          <div v-if="diagnosis && diagnosis.omissions.length > 0">
            <div style="font-size: 0.8rem; font-weight: 700; margin-bottom: 0.35rem; color: #9f1239">
              Actividades habituales omitidas en este periodo
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 0.35rem">
              <span v-for="om in diagnosis.omissions" :key="om" class="deviation-pill">
                <MIcon name="error_outline" :size="15" />
                <span>{{ om }}</span>
              </span>
            </div>
          </div>

          <div>
            <div style="font-size: 0.82rem; font-weight: 700; margin-bottom: 0.2rem">
              Factores que distinguen al estudiante frente a su grupo
            </div>
            <FeatureZScoreChart :features="currentEntry.top_contributing_features" />
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
