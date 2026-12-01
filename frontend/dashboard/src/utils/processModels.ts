import type { DfgEdge, DfgGraphResponse, DfgNode, EdgeMetricMode } from "@/types/api";
import { formatDurationSec, formatHleName } from "@/utils/pedagogy";

export type ProcessAlgorithm = "dfg" | "heuristic" | "performance";

export interface ProcessModelParams {
  algorithm: ProcessAlgorithm;
  activityThresholdPct: number; // 0..100 (100 = mostrar todas las actividades)
  pathThresholdPct: number; // 0..100 (umbral mínimo de relevancia de caminos)
  dependencyThreshold: number; // 0..1 (usado en algoritmo heurístico)
  attenuateWeakPaths: boolean;
  metricMode: EdgeMetricMode;
}

export interface StyledGraphNode {
  code: string;
  label: string;
  kind: "activity" | "boundary";
  category: string;
  weight: number;
  role?: "default" | "shared" | "student_only" | "omitted";
}

export interface StyledGraphEdge {
  id: string;
  source: string;
  target: string;
  sourceKind: "activity" | "boundary";
  targetKind: "activity" | "boundary";
  label: string;
  width: number;
  isWeak: boolean;
  dependencyScore: number;
  perfBand: "fast" | "medium" | "slow";
  role: "default" | "shared" | "student_only" | "omitted";
  rawEdge: DfgEdge;
}

export interface ReconstructedGraph {
  algorithm: ProcessAlgorithm;
  traceCount: number;
  nodes: StyledGraphNode[];
  edges: StyledGraphEdge[];
  hiddenNodesCount: number;
  hiddenEdgesCount: number;
  dominantPath: string[];
  narrativeSummary: string;
  attentionNote: string | null;
}

export interface ComparisonGraphResult {
  traceCount: number;
  nodes: StyledGraphNode[];
  edges: StyledGraphEdge[];
}

export const DEFAULT_PROCESS_PARAMS: ProcessModelParams = {
  algorithm: "dfg",
  activityThresholdPct: 80,
  pathThresholdPct: 20,
  dependencyThreshold: 0.4,
  attenuateWeakPaths: true,
  metricMode: "support",
};

function computeDependencyMap(edges: DfgEdge[]): Map<string, number> {
  const freqMap = new Map<string, number>();
  for (const edge of edges) {
    freqMap.set(`${edge.source}->${edge.target}`, edge.freq);
  }
  const depMap = new Map<string, number>();
  for (const edge of edges) {
    const fAb = edge.freq;
    if (edge.source === edge.target) {
      depMap.set(`${edge.source}->${edge.target}`, fAb / (fAb + 1));
    } else {
      const fBa = freqMap.get(`${edge.target}->${edge.source}`) ?? 0;
      depMap.set(`${edge.source}->${edge.target}`, (fAb - fBa) / (fAb + fBa + 1));
    }
  }
  return depMap;
}

function formatEdgeMetricLabel(
  edge: DfgEdge,
  mode: EdgeMetricMode,
  algorithm: ProcessAlgorithm,
  depScore: number,
): string {
  if (algorithm === "performance") {
    return `${formatDurationSec(edge.mean_time_sec)}`;
  }
  if (algorithm === "heuristic" && mode === "support") {
    return `${Math.round(edge.support * 100)}% · dep ${depScore.toFixed(2)}`;
  }
  if (mode === "mean_time_sec") {
    return formatDurationSec(edge.mean_time_sec);
  }
  if (mode === "support") {
    return `${Math.round(edge.support * 100)}%`;
  }
  return `${edge.freq}×`;
}

function extractDominantPath(nodes: DfgNode[], edges: DfgEdge[]): string[] {
  if (edges.length === 0) return [];
  const labelByCode = new Map(nodes.map((n) => [n.code, formatHleName(n.code, n.label)]));
  const outgoing = new Map<string, DfgEdge[]>();
  for (const edge of edges) {
    const list = outgoing.get(edge.source) ?? [];
    list.push(edge);
    outgoing.set(edge.source, list);
  }
  for (const list of outgoing.values()) {
    list.sort((a, b) => b.support - a.support || b.freq - a.freq);
  }

  const startNode = nodes.some((n) => n.code === "START")
    ? "START"
    : [...edges].sort((a, b) => b.freq - a.freq)[0].source;

  const visited = new Set<string>([startNode]);
  const pathCodes: string[] = [];
  let current = startNode;

  for (let step = 0; step < 8; step += 1) {
    const candidates = (outgoing.get(current) ?? []).filter(
      (e) => !visited.has(e.target) && e.target !== current,
    );
    if (candidates.length === 0) break;
    const next = candidates[0].target;
    if (next === "END") break;
    visited.add(next);
    pathCodes.push(next);
    current = next;
  }

  return pathCodes
    .filter((code) => code !== "START" && code !== "END")
    .map((code) => labelByCode.get(code) ?? formatHleName(code));
}

export function reconstructProcessGraph(
  graph: DfgGraphResponse | null,
  params: ProcessModelParams,
): ReconstructedGraph {
  if (!graph || graph.nodes.length === 0) {
    return {
      algorithm: params.algorithm,
      traceCount: 0,
      nodes: [],
      edges: [],
      hiddenNodesCount: 0,
      hiddenEdgesCount: 0,
      dominantPath: [],
      narrativeSummary: "No hay suficientes secuencias registradas para reconstruir el mapa.",
      attentionNote: null,
    };
  }

  // Calcular peso por nodo de actividad para el slider "Umbral de Actividad"
  const activityWeight = new Map<string, number>();
  for (const edge of graph.edges) {
    activityWeight.set(edge.source, (activityWeight.get(edge.source) ?? 0) + edge.freq);
    activityWeight.set(edge.target, (activityWeight.get(edge.target) ?? 0) + edge.freq);
  }
  const activityNodes = graph.nodes.filter((n) => n.kind === "activity");
  const sortedActivityNodes = [...activityNodes].sort(
    (a, b) => (activityWeight.get(b.code) ?? 0) - (activityWeight.get(a.code) ?? 0),
  );

  const keepRatio = Math.max(0.2, Math.min(1, params.activityThresholdPct / 100));
  const keepCount =
    sortedActivityNodes.length === 0
      ? 0
      : Math.max(1, Math.ceil(sortedActivityNodes.length * keepRatio));
  const keptCodes = new Set<string>([
    ...graph.nodes.filter((n) => n.kind === "boundary").map((n) => n.code),
    ...sortedActivityNodes.slice(0, keepCount).map((n) => n.code),
  ]);

  const visibleNodes: StyledGraphNode[] = graph.nodes
    .filter((n) => keptCodes.has(n.code))
    .map((n) => ({
      code: n.code,
      label: formatHleName(n.code, n.label),
      kind: n.kind,
      category: n.category,
      weight: activityWeight.get(n.code) ?? 0,
      role: "default",
    }));

  const candidateEdges = graph.edges.filter(
    (e) => keptCodes.has(e.source) && keptCodes.has(e.target),
  );
  const depMap = computeDependencyMap(candidateEdges);

  const maxFreq = Math.max(1, ...candidateEdges.map((e) => e.freq));
  const maxSupport = Math.max(0.01, ...candidateEdges.map((e) => e.support));
  const maxMeanTime = Math.max(1, ...candidateEdges.map((e) => e.mean_time_sec));
  const pathRatioThreshold = params.pathThresholdPct / 100;

  const styledEdges: StyledGraphEdge[] = [];
  let hiddenEdgesCount = 0;

  candidateEdges.forEach((edge, idx) => {
    const depScore = depMap.get(`${edge.source}->${edge.target}`) ?? 0;
    const relSupport = edge.support / maxSupport;
    const relFreq = edge.freq / maxFreq;
    const relevance = Math.max(edge.support, relFreq);

    let passes = true;
    if (params.algorithm === "heuristic") {
      // Las fronteras START/END usan umbral de relevancia suave para conservar la entrada/salida
      const isBoundary = edge.source_kind === "boundary" || edge.target_kind === "boundary";
      passes = isBoundary
        ? relevance >= pathRatioThreshold * 0.6
        : depScore >= params.dependencyThreshold && relevance >= pathRatioThreshold * 0.5;
    } else if (params.algorithm === "performance") {
      passes = relevance >= pathRatioThreshold * 0.6;
    } else {
      passes = edge.support >= pathRatioThreshold || relSupport >= pathRatioThreshold;
    }

    if (!passes && !params.attenuateWeakPaths) {
      hiddenEdgesCount += 1;
      return;
    }

    const isWeak = !passes;
    const timeRatio = edge.mean_time_sec / maxMeanTime;
    const perfBand: "fast" | "medium" | "slow" =
      timeRatio >= 0.66 ? "slow" : timeRatio >= 0.33 ? "medium" : "fast";

    const widthBase =
      params.algorithm === "performance"
        ? 2.0 + timeRatio * 5.5
        : 1.8 + Math.max(edge.support, relFreq) * 5.8;

    styledEdges.push({
      id: `e_${idx}_${edge.source}_${edge.target}`,
      source: edge.source,
      target: edge.target,
      sourceKind: edge.source_kind,
      targetKind: edge.target_kind,
      label: formatEdgeMetricLabel(edge, params.metricMode, params.algorithm, depScore),
      width: isWeak ? 1.4 : Number(widthBase.toFixed(2)),
      isWeak,
      dependencyScore: depScore,
      perfBand,
      role: "default",
      rawEdge: edge,
    });
  });

  // Mantener al menos la arista más fuerte si todo quedó oculto para evitar lienzo en blanco
  if (styledEdges.length === 0 && candidateEdges.length > 0) {
    const strongest = [...candidateEdges].sort((a, b) => b.freq - a.freq)[0];
    const depScore = depMap.get(`${strongest.source}->${strongest.target}`) ?? 0;
    styledEdges.push({
      id: `e_fallback_${strongest.source}_${strongest.target}`,
      source: strongest.source,
      target: strongest.target,
      sourceKind: strongest.source_kind,
      targetKind: strongest.target_kind,
      label: formatEdgeMetricLabel(strongest, params.metricMode, params.algorithm, depScore),
      width: 4.0,
      isWeak: false,
      dependencyScore: depScore,
      perfBand: "medium",
      role: "default",
      rawEdge: strongest,
    });
    hiddenEdgesCount = Math.max(0, hiddenEdgesCount - 1);
  }

  const activeEdgesForPath = styledEdges.filter((e) => !e.isWeak).map((e) => e.rawEdge);
  const dominantPath = extractDominantPath(
    graph.nodes.filter((n) => keptCodes.has(n.code)),
    activeEdgesForPath.length > 0 ? activeEdgesForPath : candidateEdges,
  );

  const narrativeSummary =
    dominantPath.length > 0
      ? `Los estudiantes de este grupo suelen seguir la secuencia: ${dominantPath.join(" → ")}.`
      : "No se observa una secuencia dominante clara con los filtros actuales.";

  // Detectar cuello de botella o bifurcación relevante
  const activityEdges = candidateEdges.filter(
    (e) => e.source_kind === "activity" && e.target_kind === "activity" && e.mean_time_sec > 0,
  );
  let attentionNote: string | null = null;
  if (activityEdges.length > 0) {
    const slowest = [...activityEdges].sort((a, b) => b.mean_time_sec - a.mean_time_sec)[0];
    attentionNote = `Mayor tiempo de transición entre "${formatHleName(slowest.source)}" y "${formatHleName(slowest.target)}" (${formatDurationSec(slowest.mean_time_sec)} en promedio).`;
  }

  return {
    algorithm: params.algorithm,
    traceCount: graph.trace_count,
    nodes: visibleNodes,
    edges: styledEdges,
    hiddenNodesCount: Math.max(0, activityNodes.length - keepCount),
    hiddenEdgesCount,
    dominantPath,
    narrativeSummary,
    attentionNote,
  };
}

export function buildComparisonGraph(
  studentDfg: DfgGraphResponse | null,
  clusterDfg: DfgGraphResponse | null,
): ComparisonGraphResult {
  if (!studentDfg && !clusterDfg) {
    return { traceCount: 0, nodes: [], edges: [] };
  }

  const sNodeCodes = new Set((studentDfg?.nodes ?? []).map((n) => n.code));
  const sEdgeMap = new Map<string, DfgEdge>();
  for (const e of studentDfg?.edges ?? []) {
    sEdgeMap.set(`${e.source}->${e.target}`, e);
  }

  const cEdgeMap = new Map<string, DfgEdge>();
  for (const e of clusterDfg?.edges ?? []) {
    if (e.support >= 0.35 || e.source_kind === "boundary" || e.target_kind === "boundary") {
      cEdgeMap.set(`${e.source}->${e.target}`, e);
    }
  }

  const allNodesMap = new Map<string, StyledGraphNode>();
  for (const n of studentDfg?.nodes ?? []) {
    allNodesMap.set(n.code, {
      code: n.code,
      label: formatHleName(n.code, n.label),
      kind: n.kind,
      category: n.category,
      weight: 1,
      role: "student_only",
    });
  }

  for (const edge of cEdgeMap.values()) {
    for (const [code, kind] of [
      [edge.source, edge.source_kind],
      [edge.target, edge.target_kind],
    ] as const) {
      const existing = allNodesMap.get(code);
      if (existing) {
        existing.role = "shared";
      } else if (kind === "activity" && !sNodeCodes.has(code)) {
        allNodesMap.set(code, {
          code,
          label: formatHleName(code),
          kind,
          category: "hle",
          weight: 1,
          role: "omitted",
        });
      }
    }
  }

  const edges: StyledGraphEdge[] = [];
  let idx = 0;

  for (const [key, sEdge] of sEdgeMap.entries()) {
    if (!allNodesMap.has(sEdge.source) || !allNodesMap.has(sEdge.target)) continue;
    const isShared = cEdgeMap.has(key);
    edges.push({
      id: `cmp_s_${idx++}`,
      source: sEdge.source,
      target: sEdge.target,
      sourceKind: sEdge.source_kind,
      targetKind: sEdge.target_kind,
      label: `${sEdge.freq}×`,
      width: isShared ? 3.8 : 2.8,
      isWeak: false,
      dependencyScore: 1,
      perfBand: "fast",
      role: isShared ? "shared" : "student_only",
      rawEdge: sEdge,
    });
  }

  for (const [key, cEdge] of cEdgeMap.entries()) {
    if (sEdgeMap.has(key)) continue;
    if (!allNodesMap.has(cEdge.source) || !allNodesMap.has(cEdge.target)) continue;
    // Mostrar arista punteada solo cuando conecta o evidencia una actividad omitida del clúster
    const srcRole = allNodesMap.get(cEdge.source)?.role;
    const dstRole = allNodesMap.get(cEdge.target)?.role;
    if (srcRole === "omitted" || dstRole === "omitted") {
      edges.push({
        id: `cmp_o_${idx++}`,
        source: cEdge.source,
        target: cEdge.target,
        sourceKind: cEdge.source_kind,
        targetKind: cEdge.target_kind,
        label: `Omitido (${Math.round(cEdge.support * 100)}%)`,
        width: 2.0,
        isWeak: true,
        dependencyScore: 0,
        perfBand: "medium",
        role: "omitted",
        rawEdge: cEdge,
      });
    }
  }

  return {
    traceCount: studentDfg?.trace_count ?? 0,
    nodes: Array.from(allNodesMap.values()),
    edges,
  };
}
