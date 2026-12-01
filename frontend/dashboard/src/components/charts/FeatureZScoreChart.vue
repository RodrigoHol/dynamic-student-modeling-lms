<script setup lang="ts">
import { computed } from "vue";
import VChart from "vue-echarts";
import MIcon from "@/components/common/MIcon.vue";
import type { ExplainabilityFeature } from "@/types/api";
import { describeFeatureLevel, formatFeatureName } from "@/utils/pedagogy";

const props = defineProps<{
  features: ExplainabilityFeature[];
}>();

const option = computed(() => {
  const reversed = [...props.features].reverse();
  return {
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      backgroundColor: "#ffffff",
      borderColor: "#cbd5e1",
      borderWidth: 1,
      textStyle: { color: "#0f172a", fontSize: 12 },
      formatter: (params: unknown) => {
        const arr = params as { dataIndex?: number }[];
        const idx = arr[0]?.dataIndex ?? 0;
        const item = reversed[idx];
        if (!item) return "";
        const sign = item.z_score >= 0 ? "+" : "";
        return `<strong>${formatFeatureName(item.feature)}</strong><br/>Nivel: ${describeFeatureLevel(item.z_score)} (${sign}${item.z_score.toFixed(2)} DE)`;
      },
    },
    grid: { left: 155, right: 20, top: 10, bottom: 26 },
    xAxis: {
      type: "value",
      axisLabel: { color: "#64748b", fontSize: 10 },
      splitLine: { lineStyle: { color: "#f1f5f9" } },
    },
    yAxis: {
      type: "category",
      data: reversed.map((f) => formatFeatureName(f.feature)),
      axisLabel: { color: "#334155", fontSize: 11 },
    },
    series: [
      {
        name: "Diferencia frente al promedio",
        type: "bar",
        barMaxWidth: 18,
        data: reversed.map((f) => ({
          value: Number(f.z_score.toFixed(2)),
          itemStyle: {
            color: f.z_score >= 0 ? "#28AD56" : "#D94163",
            borderRadius: f.z_score >= 0 ? [0, 4, 4, 0] : [4, 0, 0, 4],
          },
        })),
      },
    ],
  };
});
</script>

<template>
  <div class="chart-box-sm">
    <div v-if="features.length === 0" class="empty-note">
      <MIcon name="insights" :size="24" />
      <span>Sin factores destacados registrados para este periodo.</span>
    </div>
    <VChart v-else :option="option" autoresize class="echart-canvas" />
  </div>
</template>
