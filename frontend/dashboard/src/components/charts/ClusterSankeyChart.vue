<script setup lang="ts">
import { computed } from "vue";
import VChart from "vue-echarts";
import MIcon from "@/components/common/MIcon.vue";
import type { SankeyLink, SankeyNode, WindowClusterDistribution } from "@/types/api";
import { formatWindowShort, getClusterMeta } from "@/utils/pedagogy";

const props = withDefaults(
  defineProps<{
    nodes: SankeyNode[];
    links: SankeyLink[];
    windows?: WindowClusterDistribution[];
  }>(),
  {
    windows: () => [],
  },
);

const emit = defineEmits<{
  selectNode: [payload: { windowId: string; clusterId: number }];
}>();

const option = computed(() => {
  const centroidsByWin = new Map(props.windows.map((w) => [w.window_id, w.centroids]));
  const nodeMetaMap = new Map<string, { displayName: string; fullLabel: string }>();

  const safeNodes = props.nodes.map((n) => {
    const meta = getClusterMeta(n.cluster_id, centroidsByWin.get(n.window_id));
    const shortWin = formatWindowShort(n.window_id);
    const displayName = `${shortWin} · ${meta.shortName}`;
    nodeMetaMap.set(n.id, { displayName, fullLabel: `${shortWin}: ${meta.fullLabel}` });
    return {
      name: n.id,
      displayName,
      fullLabel: `${shortWin} · ${meta.fullLabel}`,
      windowId: n.window_id,
      clusterId: n.cluster_id,
      itemStyle: {
        color: meta.color,
        borderColor: meta.color,
        borderRadius: 4,
      },
    };
  });

  const validIds = new Set(safeNodes.map((n) => n.name));
  const safeLinks = props.links.filter(
    (l) => validIds.has(l.source) && validIds.has(l.target) && l.source !== l.target && l.value > 0,
  );

  return {
    tooltip: {
      trigger: "item",
      backgroundColor: "#ffffff",
      borderColor: "#cbd5e1",
      borderWidth: 1,
      textStyle: { color: "#0f172a", fontSize: 12 },
      formatter: (params: unknown) => {
        const p = params as {
          dataType?: string;
          data?: { fullLabel?: string; source?: string; target?: string; value?: number };
          value?: number;
        };
        if (p.dataType === "edge" && p.data?.source && p.data?.target) {
          const src = nodeMetaMap.get(p.data.source)?.fullLabel ?? p.data.source;
          const dst = nodeMetaMap.get(p.data.target)?.fullLabel ?? p.data.target;
          return `<strong>${p.data.value ?? 0} estudiantes</strong><br/>De: ${src}<br/>A: ${dst}`;
        }
        return `<strong>${p.data?.fullLabel ?? ""}</strong><br/>Total en periodo: ${p.value ?? 0} estudiantes`;
      },
    },
    series: [
      {
        type: "sankey",
        layout: "none",
        left: 8,
        right: 130,
        top: 12,
        bottom: 12,
        nodeWidth: 16,
        nodeGap: 14,
        emphasis: { focus: "adjacency" },
        nodeAlign: "left",
        data: safeNodes,
        links: safeLinks,
        label: {
          formatter: (params: { data?: { displayName?: string }; name: string }) =>
            params.data?.displayName ?? params.name,
          fontSize: 11,
          fontWeight: 500,
          color: "#1e293b",
        },
        lineStyle: {
          color: "gradient",
          curveness: 0.45,
          opacity: 0.42,
        },
      },
    ],
  };
});

function handleClick(params: unknown): void {
  const evt = params as {
    dataType?: string;
    data?: { windowId?: string; clusterId?: string } | null;
  };
  if (evt.dataType === "node" && evt.data?.windowId && evt.data.clusterId !== undefined) {
    emit("selectNode", {
      windowId: evt.data.windowId,
      clusterId: Number(evt.data.clusterId),
    });
  }
}
</script>

<template>
  <div class="chart-box">
    <div v-if="links.length === 0" class="empty-note">
      <MIcon name="timeline" :size="28" />
      <span>
        Se necesitan al menos dos periodos consecutivos en esta temporalidad para mostrar el flujo
        entre grupos.
      </span>
    </div>
    <VChart v-else :option="option" autoresize class="echart-canvas" @click="handleClick" />
  </div>
</template>
