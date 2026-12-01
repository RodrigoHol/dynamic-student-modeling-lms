<script setup lang="ts">
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import MIcon from "@/components/common/MIcon.vue";
import { useAnalyticsStore } from "@/stores/analytics";
import { formatGranularity, formatWindowShort } from "@/utils/pedagogy";

const store = useAnalyticsStore();

function fmt(value?: number | null, digits = 3): string {
  if (value === null || value === undefined) return "—";
  return value.toFixed(digits);
}
</script>

<template>
  <div class="view-stack">
    <header class="page-header">
      <div class="page-title-block">
        <h1>Validación Técnica del Modelo</h1>
        <p>
          Indicadores de calidad de agrupamiento, fidelidad de los mapas de procesos y tiempos de
          respuesta del sistema.
        </p>
      </div>
    </header>

    <section class="surface-card">
      <div class="card-head">
        <div>
          <h2 class="card-title">
            <MIcon name="query_stats" :size="20" style="color: #18529d" />
            <span>Métricas experimentales registradas</span>
          </h2>
          <p class="card-subtitle">
            Silueta y ARI miden cohesión y estabilidad de grupos; Fitness y Precision evalúan fidelidad
            del mapa de procesos.
          </p>
        </div>
      </div>

      <DataTable :value="store.metrics" striped-rows size="small" paginator :rows="12">
        <Column header="Temporalidad">
          <template #body="{ data }">{{ formatGranularity(data.granularity) }}</template>
        </Column>
        <Column header="Periodo">
          <template #body="{ data }">{{ formatWindowShort(data.window_id) }}</template>
        </Column>
        <Column header="Silueta">
          <template #body="{ data }">{{ fmt(data.silhouette_score) }}</template>
        </Column>
        <Column header="ARI">
          <template #body="{ data }">{{ fmt(data.ari_score) }}</template>
        </Column>
        <Column header="Fitness">
          <template #body="{ data }">{{ fmt(data.pm_fitness) }}</template>
        </Column>
        <Column header="Precision">
          <template #body="{ data }">{{ fmt(data.pm_precision) }}</template>
        </Column>
        <Column header="Latencia p50 (ms)">
          <template #body="{ data }">{{ fmt(data.p50_latency_ms, 1) }}</template>
        </Column>
        <Column header="Latencia p95 (ms)">
          <template #body="{ data }">{{ fmt(data.p95_latency_ms, 1) }}</template>
        </Column>
        <Column header="Rendimiento (ev/s)">
          <template #body="{ data }">{{ fmt(data.throughput_eps, 1) }}</template>
        </Column>
      </DataTable>
    </section>
  </div>
</template>
