<script setup lang="ts">
import { computed, reactive } from "vue";
import Button from "primevue/button";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Slider from "primevue/slider";
import ToggleSwitch from "primevue/toggleswitch";
import MIcon from "@/components/common/MIcon.vue";
import DfgGraphViewer from "@/components/graphs/DfgGraphViewer.vue";
import { useAnalyticsStore } from "@/stores/analytics";
import type { EdgeMetricMode, Granularity } from "@/types/api";
import { formatWindowShort, getClusterMeta } from "@/utils/pedagogy";
import {
  DEFAULT_PROCESS_PARAMS,
  reconstructProcessGraph,
  type ProcessAlgorithm,
  type ProcessModelParams,
} from "@/utils/processModels";

const store = useAnalyticsStore();

const params = reactive<ProcessModelParams>({ ...DEFAULT_PROCESS_PARAMS });

const algorithmOptions: { label: string; value: ProcessAlgorithm; description: string }[] = [
  {
    label: "Flujo Directo (DFG)",
    value: "dfg",
    description: "Muestra el orden real en que avanzan los estudiantes entre actividades.",
  },
  {
    label: "Heurístico (Dependencias)",
    value: "heuristic",
    description: "Filtra bucles accidentales y destaca solo las transiciones causales fuertes.",
  },
  {
    label: "Tiempos (Cuellos de Botella)",
    value: "performance",
    description: "Resalta en rojo las transiciones donde el grupo tarda más tiempo en avanzar.",
  },
];

const granularityOptions: { label: string; value: Granularity }[] = [
  { label: "Diaria", value: "daily" },
  { label: "Semanal", value: "weekly" },
  { label: "Mensual", value: "monthly" },
  { label: "Todo el curso", value: "course" },
];

const metricModeOptions: { label: string; value: EdgeMetricMode }[] = [
  { label: "% del grupo", value: "support" },
  { label: "Frecuencia", value: "freq" },
  { label: "Tiempo medio", value: "mean_time_sec" },
];

const currentWindowDist = computed(() => {
  const wins = store.evolution?.windows ?? [];
  return wins.find((w) => w.window_id === store.selectedWindowId) ?? wins[wins.length - 1] ?? null;
});

const availableClusters = computed(() => {
  const dist = currentWindowDist.value;
  const ids = dist ? Object.keys(dist.counts).map(Number) : [store.selectedClusterId];
  return ids
    .sort((a, b) => a - b)
    .map((id) => {
      const meta = getClusterMeta(id, dist?.centroids);
      return { label: meta.fullLabel, value: id };
    });
});

const windowOptions = computed(() =>
  store.windows.map((w) => ({
    label: formatWindowShort(w.window_id, w.window_start),
    value: w.window_id,
  })),
);

const activeAlgorithmMeta = computed(
  () => algorithmOptions.find((a) => a.value === params.algorithm) ?? algorithmOptions[0],
);

const reconstructed = computed(() => reconstructProcessGraph(store.clusterDfg, params));

async function onGranularityChange(): Promise<void> {
  await store.refreshRunData();
}

async function onClusterOrWindowChange(): Promise<void> {
  await store.loadClusterDetail();
}

function resetModelParams(): void {
  Object.assign(params, DEFAULT_PROCESS_PARAMS);
}
</script>

<template>
  <div class="view-stack">
    <header class="page-header">
      <div class="page-title-block">
        <h1>Rutas Empíricas de Aprendizaje</h1>
        <p>
          Explora cómo recorren las actividades del curso los estudiantes de cada grupo y ajusta qué
          caminos quieres destacar.
        </p>
      </div>

      <div class="filter-group">
        <div class="filter-field">
          <span class="filter-label">Grupo seleccionado</span>
          <Select
            v-model="store.selectedClusterId"
            :options="availableClusters"
            option-label="label"
            option-value="value"
            placeholder="Grupo"
            @change="onClusterOrWindowChange"
          />
        </div>
        <div class="filter-field">
          <span class="filter-label">Temporalidad</span>
          <Select
            v-model="store.selectedGranularity"
            :options="granularityOptions"
            option-label="label"
            option-value="value"
            @change="onGranularityChange"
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
            @change="onClusterOrWindowChange"
          />
        </div>
        <div class="filter-field">
          <span class="filter-label">Algoritmo</span>
          <Select
            v-model="params.algorithm"
            :options="algorithmOptions"
            option-label="label"
            option-value="value"
          />
        </div>
      </div>
    </header>

    <section class="routes-grid">
      <div class="surface-card">
        <div class="card-head">
          <div>
            <h2 class="card-title">
              <MIcon name="conversion_path" :size="20" style="color: #18529d" />
              <span>Grafo de Secuencia de Procesos</span>
            </h2>
            <p class="card-subtitle">
              {{ reconstructed.traceCount }} recorridos analizados · Haz clic en cualquier flecha
              para ver su detalle.
            </p>
          </div>
          <SelectButton
            v-if="params.algorithm !== 'performance'"
            v-model="params.metricMode"
            :options="metricModeOptions"
            option-label="label"
            option-value="value"
            size="small"
          />
        </div>

        <DfgGraphViewer :reconstructed="reconstructed" :height-px="500" />
      </div>

      <div class="macro-side-stack">
        <div class="surface-card">
          <div class="card-head">
            <div>
              <h2 class="card-title">
                <MIcon name="tune" :size="20" style="color: #18529d" />
                <span>Configuración del Modelo</span>
              </h2>
              <p class="card-subtitle">Ajusta el nivel de detalle para simplificar el mapa.</p>
            </div>
            <Button label="Restablecer" size="small" text @click="resetModelParams">
              <template #icon>
                <MIcon name="restart_alt" :size="17" />
              </template>
            </Button>
          </div>

          <div class="slider-control">
            <div class="slider-head">
              <span>Umbral de Actividad</span>
              <span class="slider-value">{{ params.activityThresholdPct }}%</span>
            </div>
            <Slider v-model="params.activityThresholdPct" :min="25" :max="100" :step="5" />
            <p class="slider-help">
              Reduce este valor para enfocarte solo en las actividades más frecuentes del grupo.
            </p>
          </div>

          <div class="slider-control">
            <div class="slider-head">
              <span>Umbral de Caminos</span>
              <span class="slider-value">{{ params.pathThresholdPct }}%</span>
            </div>
            <Slider v-model="params.pathThresholdPct" :min="0" :max="80" :step="5" />
            <p class="slider-help">
              Filtra o atenúa las flechas poco transitadas para dejar visibles las rutas centrales.
            </p>
          </div>

          <div v-if="params.algorithm === 'heuristic'" class="slider-control">
            <div class="slider-head">
              <span>Umbral de Dependencia</span>
              <span class="slider-value">{{ params.dependencyThreshold.toFixed(2) }}</span>
            </div>
            <Slider v-model="params.dependencyThreshold" :min="0" :max="0.9" :step="0.05" />
            <p class="slider-help">
              Exige mayor direccionalidad entre actividades para eliminar bucles de ida y vuelta.
            </p>
          </div>

          <div class="toggle-row">
            <div>
              <div style="font-size: 0.84rem; font-weight: 600">Atenuar rutas menores</div>
              <p class="slider-help">
                En lugar de ocultarlas, dibuja las rutas secundarias en gris tenue.
              </p>
            </div>
            <ToggleSwitch v-model="params.attenuateWeakPaths" />
          </div>

          <p
            v-if="reconstructed.hiddenNodesCount > 0 || reconstructed.hiddenEdgesCount > 0"
            class="hint-text"
          >
            Ocultando {{ reconstructed.hiddenNodesCount }} actividades y
            {{ reconstructed.hiddenEdgesCount }} transiciones secundarias.
          </p>
        </div>

        <div class="surface-card">
          <h2 class="card-title">
            <MIcon name="menu_book" :size="20" style="color: #28ad56" />
            <span>Resumen de Interpretabilidad</span>
          </h2>

          <div class="interpret-box">
            <h4>
              <MIcon name="star" :size="17" filled />
              <span>Ruta Dominante</span>
            </h4>
            <p>{{ reconstructed.narrativeSummary }}</p>
          </div>

          <div v-if="reconstructed.attentionNote" class="attention-box">
            <strong>Punto de atención:</strong> {{ reconstructed.attentionNote }}
          </div>

          <p class="hint-text">
            <strong>{{ activeAlgorithmMeta.label }}:</strong> {{ activeAlgorithmMeta.description }}
          </p>
        </div>
      </div>
    </section>
  </div>
</template>
