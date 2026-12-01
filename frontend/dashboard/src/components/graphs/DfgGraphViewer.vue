<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import cytoscape, { type Core, type StylesheetStyle } from "cytoscape";
import dagre from "cytoscape-dagre";
import MIcon from "@/components/common/MIcon.vue";
import type { DfgEdge, DfgGraphResponse, EdgeMetricMode } from "@/types/api";
import { formatDurationSec, formatHleName } from "@/utils/pedagogy";
import {
  DEFAULT_PROCESS_PARAMS,
  reconstructProcessGraph,
  type ComparisonGraphResult,
  type ReconstructedGraph,
  type StyledGraphEdge,
  type StyledGraphNode,
} from "@/utils/processModels";

cytoscape.use(dagre);

const props = withDefaults(
  defineProps<{
    graph?: DfgGraphResponse | null;
    reconstructed?: ReconstructedGraph | null;
    comparison?: ComparisonGraphResult | null;
    metricMode?: EdgeMetricMode;
    heightPx?: number;
  }>(),
  {
    graph: null,
    reconstructed: null,
    comparison: null,
    metricMode: "support",
    heightPx: 460,
  },
);

const containerRef = ref<HTMLElement | null>(null);
const selectedEdge = ref<StyledGraphEdge | null>(null);
let cy: Core | null = null;

const resolvedModel = computed<{
  nodes: StyledGraphNode[];
  edges: StyledGraphEdge[];
  traceCount: number;
  isComparison: boolean;
  algorithm: "dfg" | "heuristic" | "performance";
}>(() => {
  if (props.comparison) {
    return {
      nodes: props.comparison.nodes,
      edges: props.comparison.edges,
      traceCount: props.comparison.traceCount,
      isComparison: true,
      algorithm: "dfg",
    };
  }
  if (props.reconstructed) {
    return {
      nodes: props.reconstructed.nodes,
      edges: props.reconstructed.edges,
      traceCount: props.reconstructed.traceCount,
      isComparison: false,
      algorithm: props.reconstructed.algorithm,
    };
  }
  const fallback = reconstructProcessGraph(props.graph, {
    ...DEFAULT_PROCESS_PARAMS,
    activityThresholdPct: 100,
    pathThresholdPct: 0,
    attenuateWeakPaths: true,
    metricMode: props.metricMode,
  });
  return {
    nodes: fallback.nodes,
    edges: fallback.edges,
    traceCount: fallback.traceCount,
    isComparison: false,
    algorithm: fallback.algorithm,
  };
});

const NODE_STYLE_BY_CODE: Record<string, { bg: string; border: string; text: string }> = {
  ACCESO_CURSO: { bg: "#EEF2F7", border: "#475569", text: "#1E293B" },
  CONSULTA_RECURSO: { bg: "#EBF2FC", border: "#18529D", text: "#103B73" },
  INTENTO_CUESTIONARIO: { bg: "#E8F7EE", border: "#28AD56", text: "#145A2D" },
  PARTICIPACION_FORO: { bg: "#FEF3C7", border: "#D97706", text: "#78350F" },
  ENVIO_TAREA: { bg: "#F3E8FF", border: "#7C3AED", text: "#4C1D95" },
  REVISION_RETROALIMENTACION: { bg: "#E6F7F7", border: "#0D9488", text: "#115E59" },
};

function nodeColors(node: StyledGraphNode, isComparison: boolean): { bg: string; border: string; text: string } {
  if (node.kind === "boundary") {
    return { bg: "#F8FAFC", border: "#18529D", text: "#18529D" };
  }
  if (isComparison) {
    if (node.role === "omitted") {
      return { bg: "#FEE2E2", border: "#DC2626", text: "#991B1B" };
    }
    if (node.role === "shared") {
      return { bg: "#E8F7EE", border: "#28AD56", text: "#145A2D" };
    }
    return { bg: "#EEF4FC", border: "#18529D", text: "#103B73" };
  }
  return (
    NODE_STYLE_BY_CODE[node.code] ?? {
      bg: "#EEF4FC",
      border: "#18529D",
      text: "#0F172A",
    }
  );
}

function edgeColors(edge: StyledGraphEdge, isComparison: boolean, algorithm: string): {
  color: string;
  opacity: number;
  lineStyle: "solid" | "dashed" | "dotted";
} {
  if (isComparison) {
    if (edge.role === "omitted") {
      return { color: "#DC2626", opacity: 0.9, lineStyle: "dotted" };
    }
    if (edge.role === "shared") {
      return { color: "#28AD56", opacity: 0.95, lineStyle: "solid" };
    }
    return { color: "#18529D", opacity: 0.9, lineStyle: "solid" };
  }
  if (edge.isWeak) {
    return { color: "#94A3B8", opacity: 0.45, lineStyle: "dashed" };
  }
  if (algorithm === "performance") {
    if (edge.perfBand === "slow") return { color: "#DC2626", opacity: 0.95, lineStyle: "solid" };
    if (edge.perfBand === "medium") return { color: "#D97706", opacity: 0.9, lineStyle: "solid" };
    return { color: "#28AD56", opacity: 0.9, lineStyle: "solid" };
  }
  return { color: "#18529D", opacity: 0.9, lineStyle: "solid" };
}

function renderGraph(): void {
  if (!containerRef.value) return;
  if (cy) {
    cy.destroy();
    cy = null;
  }
  selectedEdge.value = null;

  const model = resolvedModel.value;
  if (model.nodes.length === 0) return;

  const elements = [
    ...model.nodes.map((node) => {
      const palette = nodeColors(node, model.isComparison);
      return {
        classes: model.isComparison && node.role === "omitted" ? "omitted-node" : "",
        data: {
          id: node.code,
          label: node.label,
          kind: node.kind,
          bg: palette.bg,
          border: palette.border,
          textColor: palette.text,
        },
      };
    }),
    ...model.edges.map((edge) => {
      const style = edgeColors(edge, model.isComparison, model.algorithm);
      const classes = [
        edge.isWeak ? "weak-edge" : "",
        model.isComparison && edge.role === "omitted" ? "omitted-edge" : "",
      ]
        .filter(Boolean)
        .join(" ");
      return {
        classes,
        data: {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          label: edge.label,
          width: edge.width,
          lineColor: style.color,
          styledEdge: edge,
        },
      };
    }),
  ];

  const styles: StylesheetStyle[] = [
    {
      selector: "node",
      style: {
        label: "data(label)",
        "text-valign": "center",
        "text-halign": "center",
        "background-color": "data(bg)",
        "border-color": "data(border)",
        "border-width": 2,
        "border-style": "solid",
        color: "data(textColor)",
        "font-size": 11,
        "font-weight": 600,
        width: "label",
        height: 40,
        padding: "13px",
        shape: "round-rectangle",
        "text-wrap": "wrap",
        "text-max-width": "135px",
      },
    },
    {
      selector: "node.omitted-node",
      style: {
        "border-style": "dashed",
      },
    },
    {
      selector: 'node[kind = "boundary"]',
      style: {
        shape: "round-rectangle",
        "border-width": 1.8,
        "font-weight": 700,
        width: 58,
        height: 32,
      },
    },
    {
      selector: "edge",
      style: {
        width: "data(width)",
        "line-color": "data(lineColor)",
        "target-arrow-color": "data(lineColor)",
        "target-arrow-shape": "triangle",
        "line-style": "solid",
        opacity: 0.92,
        "curve-style": "bezier",
        label: "data(label)",
        "font-size": 10,
        "font-weight": 600,
        "text-background-color": "#ffffff",
        "text-background-opacity": 0.92,
        "text-background-padding": "3px",
        color: "#0f172a",
      },
    },
    {
      selector: "edge.weak-edge",
      style: {
        "line-style": "dashed",
        opacity: 0.45,
      },
    },
    {
      selector: "edge.omitted-edge",
      style: {
        "line-style": "dotted",
        opacity: 0.9,
      },
    },
    {
      selector: "edge:selected",
      style: {
        "line-color": "#103B73",
        "target-arrow-color": "#103B73",
        opacity: 1,
      },
    },
  ];

  cy = cytoscape({
    container: containerRef.value,
    elements,
    style: styles,
    layout: {
      name: "dagre",
      rankDir: "LR",
      nodeSep: 44,
      rankSep: 68,
    } as cytoscape.LayoutOptions,
  });

  cy.on("tap", "edge", (evt) => {
    const raw = evt.target.data("styledEdge") as StyledGraphEdge | undefined;
    selectedEdge.value = raw ?? null;
  });
}

function fitGraph(): void {
  cy?.fit(undefined, 24);
}

function zoomBy(factor: number): void {
  if (!cy) return;
  cy.zoom({
    level: cy.zoom() * factor,
    renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
  });
}

function inspectorEdgeSummary(raw: DfgEdge): string {
  return `${formatHleName(raw.source)} → ${formatHleName(raw.target)}`;
}

watch(resolvedModel, renderGraph, { deep: true });
onMounted(renderGraph);
onBeforeUnmount(() => {
  cy?.destroy();
  cy = null;
});
</script>

<template>
  <div class="dfg-wrapper">
    <div class="dfg-toolbar">
      <div class="dfg-legend-strip">
        <template v-if="resolvedModel.isComparison">
          <span class="dfg-legend-chip">
            <span class="dfg-dot" style="background: #28ad56" /> Coincide con el grupo
          </span>
          <span class="dfg-legend-chip">
            <span class="dfg-dot" style="background: #18529d" /> Ruta propia del estudiante
          </span>
          <span class="dfg-legend-chip">
            <span class="dfg-dot" style="background: #dc2626" /> Actividad omitida del grupo
          </span>
        </template>
        <template v-else-if="resolvedModel.algorithm === 'performance'">
          <span class="dfg-legend-chip">
            <span class="dfg-dot" style="background: #28ad56" /> Transición rápida
          </span>
          <span class="dfg-legend-chip">
            <span class="dfg-dot" style="background: #d97706" /> Pausa moderada
          </span>
          <span class="dfg-legend-chip">
            <span class="dfg-dot" style="background: #dc2626" /> Cuello de botella
          </span>
        </template>
        <template v-else>
          <span class="dfg-legend-chip">
            <span class="dfg-dot" style="background: #18529d" /> Ruta frecuente (flecha más gruesa)
          </span>
          <span class="dfg-legend-chip">
            <span class="dfg-dot" style="background: #94a3b8" /> Ruta menos frecuente
          </span>
        </template>
      </div>

      <div class="dfg-actions">
        <button type="button" class="icon-btn" title="Acercar" @click="zoomBy(1.2)">
          <MIcon name="zoom_in" :size="17" />
        </button>
        <button type="button" class="icon-btn" title="Alejar" @click="zoomBy(0.84)">
          <MIcon name="zoom_out" :size="17" />
        </button>
        <button type="button" class="icon-btn" @click="fitGraph">
          <MIcon name="fit_screen" :size="17" />
          <span>Ajustar</span>
        </button>
      </div>
    </div>

    <div
      v-if="resolvedModel.nodes.length === 0"
      class="empty-note"
      :style="{ height: `${heightPx}px` }"
    >
      <MIcon name="account_tree" :size="30" />
      <span>Sin secuencia de actividades disponible para la selección actual.</span>
    </div>
    <div
      v-else
      ref="containerRef"
      class="cytoscape-canvas"
      :style="{ height: `${heightPx}px` }"
    />

    <div v-if="selectedEdge" class="edge-inspector">
      <span>
        <strong>{{ inspectorEdgeSummary(selectedEdge.rawEdge) }}</strong> ·
        {{ Math.round(selectedEdge.rawEdge.support * 100) }}% del grupo ({{ selectedEdge.rawEdge.freq }}
        transiciones) · Tiempo medio: {{ formatDurationSec(selectedEdge.rawEdge.mean_time_sec) }}
      </span>
      <span v-if="resolvedModel.algorithm === 'heuristic'" class="meta-pill">
        Índice de dependencia: {{ selectedEdge.dependencyScore.toFixed(2) }}
      </span>
    </div>
  </div>
</template>
