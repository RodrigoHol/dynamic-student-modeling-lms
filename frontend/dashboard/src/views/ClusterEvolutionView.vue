<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import InputText from "primevue/inputtext";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Tag from "primevue/tag";
import ClusterDistributionChart from "@/components/charts/ClusterDistributionChart.vue";
import ClusterDonutChart from "@/components/charts/ClusterDonutChart.vue";
import ClusterSankeyChart from "@/components/charts/ClusterSankeyChart.vue";
import MIcon from "@/components/common/MIcon.vue";
import { useAnalyticsStore } from "@/stores/analytics";
import type { Granularity } from "@/types/api";
import {
  formatCompactNumber,
  formatFeatureName,
  formatWindowShort,
  getClusterMeta,
  summarizeTransitionReason,
} from "@/utils/pedagogy";

const store = useAnalyticsStore();
const router = useRouter();

const distViewMode = ref<"donut" | "bars">("donut");
const studentSearch = ref("");

const granularityOptions: { label: string; value: Granularity }[] = [
  { label: "Diaria", value: "daily" },
  { label: "Semanal", value: "weekly" },
  { label: "Mensual", value: "monthly" },
  { label: "Todo el curso", value: "course" },
];

const distModeOptions = [
  { label: "Actual", value: "donut" },
  { label: "Histórico", value: "bars" },
];

const courseOptions = computed(() =>
  store.courses.map((c) => ({ label: c.title || c.course_id, value: c.course_id })),
);

const runOptions = computed(() =>
  store.runs.map((r) => ({
    label: `${r.run_id} · ${r.clustering_algorithm ?? r.mode}`,
    value: r.run_id,
  })),
);

const windowOptions = computed(() =>
  store.windows.map((w) => ({
    label: `${formatWindowShort(w.window_id, w.window_start)} (${w.student_count} est.)`,
    value: w.window_id,
  })),
);

const currentWindowDist = computed(() => {
  const wins = store.evolution?.windows ?? [];
  if (wins.length === 0) return null;
  return wins.find((w) => w.window_id === store.selectedWindowId) ?? wins[wins.length - 1];
});

const clusterLegendItems = computed(() => {
  const dist = currentWindowDist.value;
  if (!dist) return [];
  const total = Math.max(1, dist.total_students);
  return Object.entries(dist.counts)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([cid, count]) => {
      const meta = getClusterMeta(cid, dist.centroids);
      return {
        ...meta,
        count,
        pct: Math.round((count / total) * 100),
      };
    });
});

const selectedClusterMeta = computed(() =>
  getClusterMeta(store.selectedClusterId, currentWindowDist.value?.centroids),
);

const totalTransitions = computed(() =>
  (store.evolution?.windows ?? []).reduce((acc, w) => acc + w.transition_count, 0),
);

const activeGroupsCount = computed(() => {
  const dist = currentWindowDist.value;
  if (!dist) return 0;
  return Object.entries(dist.counts).filter(([, count]) => count > 0).length;
});

const eventsAnalyzedDisplay = computed(() => {
  const events = store.selectedRun?.events_processed ?? 0;
  if (events > 0) return formatCompactNumber(events);
  return String(store.students.length);
});

const recentTransitions = computed(() =>
  store.clusterStudents.filter((s) => s.transition_detected),
);

const filteredClusterStudents = computed(() => {
  const q = studentSearch.value.trim().toLowerCase();
  if (!q) return store.clusterStudents;
  return store.clusterStudents.filter((s) => s.student_id.toLowerCase().includes(q));
});

async function onFilterChange(): Promise<void> {
  await store.refreshRunData();
}

async function onRunChange(): Promise<void> {
  if (store.selectedRunId) {
    store.connectWebSocket(store.selectedRunId);
    await store.refreshRunData();
  }
}

async function onWindowChange(): Promise<void> {
  await Promise.all([store.loadClusterDetail(), store.loadStudentDetail()]);
}

async function handleSelectCluster(clusterId: number): Promise<void> {
  store.selectedClusterId = clusterId;
  await store.loadClusterDetail();
}

async function handleSelectSankeyNode(payload: {
  windowId: string;
  clusterId: number;
}): Promise<void> {
  store.selectedWindowId = payload.windowId;
  store.selectedClusterId = payload.clusterId;
  await store.loadClusterDetail();
}

async function openStudent(studentId: string): Promise<void> {
  store.selectedStudentId = studentId;
  await store.loadStudentDetail();
  await router.push("/student");
}

async function openClusterGraph(): Promise<void> {
  await store.loadClusterDetail();
  await router.push("/process");
}
</script>

<template>
  <div class="view-stack">
    <header class="page-header">
      <div class="page-title-block">
        <h1>Evolución Dinámica (Vista Macroscópica)</h1>
        <p>
          Panorama general del curso: cómo se agrupan los estudiantes y cómo cambian sus hábitos con
          el tiempo.
        </p>
      </div>

      <div class="filter-group">
        <div class="filter-field">
          <span class="filter-label">Curso</span>
          <Select
            v-model="store.selectedCourseId"
            :options="courseOptions"
            option-label="label"
            option-value="value"
            placeholder="Curso"
            @change="onFilterChange"
          />
        </div>
        <div class="filter-field">
          <span class="filter-label">Análisis</span>
          <Select
            v-model="store.selectedRunId"
            :options="runOptions"
            option-label="label"
            option-value="value"
            placeholder="Seleccionar análisis"
            @change="onRunChange"
          />
        </div>
        <div class="filter-field">
          <span class="filter-label">Temporalidad</span>
          <Select
            v-model="store.selectedGranularity"
            :options="granularityOptions"
            option-label="label"
            option-value="value"
            @change="onFilterChange"
          />
        </div>
        <div class="filter-field">
          <span class="filter-label">Periodo</span>
          <Select
            v-model="store.selectedWindowId"
            :options="windowOptions"
            option-label="label"
            option-value="value"
            placeholder="Periodo"
            @change="onWindowChange"
          />
        </div>
        <Button
          label="Actualizar"
          size="small"
          outlined
          :loading="store.loading"
          @click="onFilterChange"
        >
          <template #icon>
            <MIcon name="refresh" :size="17" />
          </template>
        </Button>
      </div>
    </header>

    <section class="kpi-grid">
      <div class="kpi-card">
        <div>
          <div class="kpi-label">Estudiantes Activos</div>
          <div class="kpi-value">{{ store.students.length }}</div>
          <div class="kpi-sub">Con perfil en esta temporalidad</div>
        </div>
        <span class="kpi-icon-badge blue">
          <MIcon name="groups" :size="22" />
        </span>
      </div>

      <div class="kpi-card">
        <div>
          <div class="kpi-label">Eventos Analizados</div>
          <div class="kpi-value">{{ eventsAnalyzedDisplay }}</div>
          <div class="kpi-sub">Interacciones procesadas del LMS</div>
        </div>
        <span class="kpi-icon-badge green">
          <MIcon name="bolt" :size="22" />
        </span>
      </div>

      <div class="kpi-card">
        <div>
          <div class="kpi-label">Grupos Detectados</div>
          <div class="kpi-value">{{ activeGroupsCount }}</div>
          <div class="kpi-sub">
            En {{ store.selectedWindowId ? formatWindowShort(store.selectedWindowId) : "el periodo" }}
          </div>
        </div>
        <span class="kpi-icon-badge blue">
          <MIcon name="workspaces" :size="22" />
        </span>
      </div>

      <div class="kpi-card">
        <div>
          <div class="kpi-label">Cambios de Perfil</div>
          <div class="kpi-value">{{ totalTransitions }}</div>
          <div class="kpi-sub">Transiciones entre periodos</div>
        </div>
        <span class="kpi-icon-badge green">
          <MIcon name="swap_horiz" :size="22" />
        </span>
      </div>
    </section>

    <section class="macro-grid">
      <div class="surface-card">
        <div class="card-head">
          <div>
            <h2 class="card-title">
              <MIcon name="timeline" :size="20" style="color: #18529d" />
              <span>Evolución de Grupos</span>
            </h2>
            <p class="card-subtitle">
              Haz clic en cualquier bloque para inspeccionar a sus integrantes y su ruta.
            </p>
          </div>
        </div>

        <ClusterSankeyChart
          :nodes="store.evolution?.sankey_nodes ?? []"
          :links="store.evolution?.sankey_links ?? []"
          :windows="store.evolution?.windows ?? []"
          @select-node="handleSelectSankeyNode"
        />

        <div v-if="clusterLegendItems.length > 0" class="cluster-legend">
          <button
            v-for="item in clusterLegendItems"
            :key="item.id"
            type="button"
            class="cluster-legend-item"
            :class="{ active: item.id === store.selectedClusterId }"
            @click="handleSelectCluster(item.id)"
          >
            <span class="legend-swatch" :style="{ backgroundColor: item.color }" />
            <span>{{ item.shortName }}: {{ item.descriptor }} ({{ item.pct }}%)</span>
          </button>
        </div>
      </div>

      <div class="macro-side-stack">
        <div class="surface-card">
          <div class="card-head">
            <div>
              <h2 class="card-title">
                <MIcon name="donut_large" :size="20" style="color: #28ad56" />
                <span>Distribución Actual</span>
              </h2>
              <p class="card-subtitle">
                {{
                  currentWindowDist
                    ? formatWindowShort(currentWindowDist.window_id, currentWindowDist.window_start)
                    : "Sin periodo"
                }}
              </p>
            </div>
            <SelectButton
              v-model="distViewMode"
              :options="distModeOptions"
              option-label="label"
              option-value="value"
              size="small"
            />
          </div>

          <ClusterDonutChart
            v-if="distViewMode === 'donut'"
            :window-dist="currentWindowDist"
            @select-cluster="handleSelectCluster"
          />
          <ClusterDistributionChart v-else :windows="store.evolution?.windows ?? []" />
        </div>

        <div class="surface-card">
          <div class="card-head">
            <div>
              <h2 class="card-title">
                <MIcon name="sync_alt" :size="20" style="color: #18529d" />
                <span>Transiciones de Estado</span>
              </h2>
              <p class="card-subtitle">
                Estudiantes que cambiaron de grupo en {{ selectedClusterMeta.shortName }}
              </p>
            </div>
          </div>

          <div v-if="recentTransitions.length === 0" class="empty-note">
            <MIcon name="check_circle" :size="24" style="color: #28ad56" />
            <span>Sin cambios de grupo en este segmento durante el periodo actual.</span>
          </div>

          <div v-else class="transition-list">
            <button
              v-for="item in recentTransitions"
              :key="item.student_id"
              type="button"
              class="transition-item"
              @click="openStudent(item.student_id)"
            >
              <div class="transition-top">
                <span>{{ item.student_id }}</span>
                <span class="transition-route">
                  {{
                    item.previous_cluster_id !== null && item.previous_cluster_id !== undefined
                      ? getClusterMeta(item.previous_cluster_id).shortName
                      : "Inicio"
                  }}
                  → {{ getClusterMeta(item.cluster_id).shortName }}
                </span>
              </div>
              <div class="transition-reason">
                {{ summarizeTransitionReason(item.top_contributing_features) }}
              </div>
            </button>
          </div>
        </div>
      </div>
    </section>

    <section class="surface-card">
      <div class="card-head">
        <div>
          <h2 class="card-title">
            <span class="legend-swatch" :style="{ backgroundColor: selectedClusterMeta.color }" />
            <span>
              Integrantes de {{ selectedClusterMeta.fullLabel }} ({{
                store.selectedWindowId ? formatWindowShort(store.selectedWindowId) : "-"
              }})
            </span>
          </h2>
          <p class="card-subtitle">
            Selecciona un estudiante para diagnosticar su ruta individual o abre el mapa de procesos
            del grupo.
          </p>
        </div>

        <div class="inline-controls">
          <InputText
            v-model="studentSearch"
            placeholder="Buscar estudiante..."
            size="small"
          />
          <Button label="Ver ruta del grupo" size="small" @click="openClusterGraph">
            <template #icon>
              <MIcon name="conversion_path" :size="17" />
            </template>
          </Button>
        </div>
      </div>

      <DataTable
        :value="filteredClusterStudents"
        striped-rows
        size="small"
        paginator
        :rows="8"
      >
        <Column field="student_id" header="Estudiante" />
        <Column header="Evolución">
          <template #body="{ data }">
            <Tag
              v-if="data.transition_detected && data.previous_cluster_id !== null"
              severity="warn"
              :value="`Vino de ${getClusterMeta(data.previous_cluster_id).shortName}`"
            />
            <Tag v-else severity="success" value="Estable" />
          </template>
        </Column>
        <Column header="Rasgos distintivos">
          <template #body="{ data }">
            <span
              v-for="feat in data.top_contributing_features"
              :key="feat.feature"
              class="feat-chip"
            >
              <MIcon
                :name="feat.z_score >= 0 ? 'arrow_upward' : 'arrow_downward'"
                :size="14"
                :style="{ color: feat.z_score >= 0 ? '#28AD56' : '#D94163' }"
              />
              {{ formatFeatureName(feat.feature) }}
            </span>
          </template>
        </Column>
        <Column header="Detalle">
          <template #body="{ data }">
            <Button label="Ver perfil" size="small" text @click="openStudent(data.student_id)">
              <template #icon>
                <MIcon name="person" :size="17" />
              </template>
            </Button>
          </template>
        </Column>
      </DataTable>
    </section>
  </div>
</template>
