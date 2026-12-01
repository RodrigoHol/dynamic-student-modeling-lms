<script setup lang="ts">
import { computed } from "vue";
import VChart from "vue-echarts";
import MIcon from "@/components/common/MIcon.vue";
import type { WindowClusterDistribution } from "@/types/api";
import { formatWindowShort, getClusterMeta } from "@/utils/pedagogy";

const props = defineProps<{
  windows: WindowClusterDistribution[];
}>();

const option = computed(() => {
  const xLabels = props.windows.map((w) => formatWindowShort(w.window_id, w.window_start));
  const latestCentroids = props.windows[props.windows.length - 1]?.centroids;
  const clusterIds = Array.from(
    new Set(props.windows.flatMap((w) => Object.keys(w.counts))),
  ).sort((a, b) => Number(a) - Number(b));

  const series = clusterIds.map((cid) => {
    const meta = getClusterMeta(cid, latestCentroids);
    return {
      name: meta.shortName,
      type: "bar",
      stack: "total",
      emphasis: { focus: "series" },
      itemStyle: { color: meta.color },
      data: props.windows.map((w) => w.counts[cid] ?? 0),
    };
  });

  return {
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      backgroundColor: "#ffffff",
      borderColor: "#cbd5e1",
      borderWidth: 1,
      textStyle: { color: "#0f172a", fontSize: 12 },
    },
    legend: {
      top: 0,
      icon: "roundRect",
      itemWidth: 12,
      itemHeight: 8,
      textStyle: { fontSize: 11, color: "#475569" },
    },
    grid: { left: 42, right: 16, top: 36, bottom: 28 },
    xAxis: {
      type: "category",
      data: xLabels,
      axisLabel: { color: "#475569", fontSize: 11 },
    },
    yAxis: {
      type: "value",
      name: "Estudiantes",
      nameTextStyle: { color: "#64748b", fontSize: 11 },
      splitLine: { lineStyle: { color: "#f1f5f9" } },
    },
    series,
  };
});
</script>

<template>
  <div class="chart-box-donut">
    <div v-if="windows.length === 0" class="empty-note">
      <MIcon name="bar_chart" :size="26" />
      <span>Sin periodos materializados para esta selección.</span>
    </div>
    <VChart v-else :option="option" autoresize class="echart-canvas" />
  </div>
</template>
