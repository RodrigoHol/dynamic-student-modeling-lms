<script setup lang="ts">
import { computed } from "vue";
import VChart from "vue-echarts";
import MIcon from "@/components/common/MIcon.vue";
import type { WindowClusterDistribution } from "@/types/api";
import { getClusterMeta } from "@/utils/pedagogy";

const props = defineProps<{
  windowDist: WindowClusterDistribution | null;
}>();

const emit = defineEmits<{
  selectCluster: [clusterId: number];
}>();

const option = computed(() => {
  const dist = props.windowDist;
  if (!dist) return {};

  const entries = Object.entries(dist.counts)
    .filter(([, count]) => count > 0)
    .sort((a, b) => Number(a[0]) - Number(b[0]));

  const data = entries.map(([cid, count]) => {
    const meta = getClusterMeta(cid, dist.centroids);
    return {
      name: meta.shortName,
      fullLabel: meta.fullLabel,
      clusterId: meta.id,
      value: count,
      itemStyle: { color: meta.color },
    };
  });

  return {
    tooltip: {
      trigger: "item",
      backgroundColor: "#ffffff",
      borderColor: "#cbd5e1",
      borderWidth: 1,
      textStyle: { color: "#0f172a", fontSize: 12 },
      formatter: (params: unknown) => {
        const p = params as {
          data?: { fullLabel?: string; value?: number };
          percent?: number;
        };
        return `<strong>${p.data?.fullLabel ?? ""}</strong><br/>${p.data?.value ?? 0} estudiantes (${p.percent ?? 0}%)`;
      },
    },
    legend: {
      bottom: 0,
      icon: "circle",
      itemWidth: 10,
      itemHeight: 10,
      textStyle: { fontSize: 11, color: "#475569" },
    },
    title: {
      text: String(dist.total_students),
      subtext: "Estudiantes",
      left: "center",
      top: "33%",
      textStyle: { fontSize: 22, fontWeight: 700, color: "#0f172a" },
      subtextStyle: { fontSize: 11, color: "#64748b" },
    },
    series: [
      {
        type: "pie",
        radius: ["50%", "74%"],
        center: ["50%", "44%"],
        avoidLabelOverlap: true,
        itemStyle: {
          borderColor: "#ffffff",
          borderWidth: 2,
        },
        label: {
          show: true,
          formatter: "{d}%",
          fontSize: 11,
          fontWeight: 600,
          color: "#1e293b",
        },
        data,
      },
    ],
  };
});

function handleClick(params: unknown): void {
  const evt = params as { data?: { clusterId?: number } };
  if (evt.data?.clusterId !== undefined) {
    emit("selectCluster", evt.data.clusterId);
  }
}
</script>

<template>
  <div class="chart-box-donut">
    <div v-if="!windowDist || windowDist.total_students === 0" class="empty-note">
      <MIcon name="donut_large" :size="26" />
      <span>Sin estudiantes registrados en el periodo actual.</span>
    </div>
    <VChart v-else :option="option" autoresize class="echart-canvas" @click="handleClick" />
  </div>
</template>
