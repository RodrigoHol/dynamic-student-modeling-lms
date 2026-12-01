import type {
  DfgGraphResponse,
  ExplainabilityFeature,
  Granularity,
  StudentWindowEntry,
} from "@/types/api";

export interface ClusterMeta {
  id: number;
  letter: string;
  shortName: string;
  fullLabel: string;
  descriptor: string;
  color: string;
  softBg: string;
}

export interface LearningStyleAssessment {
  label: string;
  icon: string;
  color: string;
  softBg: string;
  confidencePct: number;
  summary: string;
  evidences: string[];
  disclaimer: string;
}

export interface StudentDiagnosis {
  alignmentPct: number;
  omissions: string[];
  extraSteps: string[];
  headline: string;
  narrative: string;
}

export const CLUSTER_PALETTE: { color: string; softBg: string }[] = [
  { color: "#18529D", softBg: "#EEF4FC" },
  { color: "#28AD56", softBg: "#E9F8EF" },
  { color: "#E68A1E", softBg: "#FEF3C7" },
  { color: "#D94163", softBg: "#FDECEF" },
  { color: "#6B5CE7", softBg: "#F2F0FE" },
  { color: "#0E8A9E", softBg: "#E6F7FA" },
];

const OUTLIER_STYLE = { color: "#64748B", softBg: "#F1F5F9" };

const FEATURE_LABELS: Record<string, string> = {
  total_events: "Actividad total",
  active_days: "Días activos",
  regularity_index: "Constancia semanal",
  session_count: "Sesiones de estudio",
  mean_session_duration_sec: "Duración media de sesión",
  hle_freq_ACCESO_CURSO: "Accesos al curso",
  hle_freq_CONSULTA_RECURSO: "Consulta de recursos",
  hle_freq_PARTICIPACION_FORO: "Participación en foros",
  hle_freq_ENVIO_TAREA: "Envío de tareas",
  hle_freq_INTENTO_CUESTIONARIO: "Intentos de cuestionario",
  hle_freq_REVISION_RETROALIMENTACION: "Revisión de retroalimentación",
  hle_freq_OTRO: "Otras interacciones",
};

const HLE_HUMAN_NAMES: Record<string, string> = {
  START: "Inicio",
  END: "Fin",
  ACCESO_CURSO: "Ingreso al curso",
  CONSULTA_RECURSO: "Visualizar recurso",
  PARTICIPACION_FORO: "Participación en foro",
  ENVIO_TAREA: "Envío de tarea",
  INTENTO_CUESTIONARIO: "Intentar cuestionario",
  REVISION_RETROALIMENTACION: "Revisar retroalimentación",
  OTRO: "Otra actividad",
};

const GRANULARITY_LABELS: Record<Granularity, string> = {
  daily: "Diaria (día a día)",
  weekly: "Semanal (recomendada)",
  monthly: "Mensual (acumulada)",
  course: "Todo el curso",
};

export function formatGranularity(granularity: Granularity | string): string {
  return GRANULARITY_LABELS[granularity as Granularity] ?? granularity;
}

export function formatHleName(code: string, fallbackLabel?: string): string {
  return HLE_HUMAN_NAMES[code] ?? fallbackLabel ?? code.replace(/_/g, " ").toLowerCase();
}

export function formatFeatureName(key: string): string {
  if (FEATURE_LABELS[key]) return FEATURE_LABELS[key];
  if (key.startsWith("hle_freq_")) {
    return formatHleName(key.slice("hle_freq_".length));
  }
  return key.replace(/_/g, " ");
}

export function describeFeatureLevel(zScore: number): string {
  if (zScore >= 1.0) return "muy alto frente al grupo";
  if (zScore >= 0.35) return "por encima del promedio";
  if (zScore <= -1.0) return "muy bajo frente al grupo";
  if (zScore <= -0.35) return "por debajo del promedio";
  return "cercano al promedio";
}

export function summarizeTransitionReason(features: ExplainabilityFeature[]): string {
  if (!features || features.length === 0) {
    return "Cambio general en el ritmo de interacción.";
  }
  const top = features[0];
  const featName = formatFeatureName(top.feature).toLowerCase();
  if (top.z_score >= 0.5) {
    return `Aumento notable en ${featName}.`;
  }
  if (top.z_score <= -0.5) {
    return `Disminución en ${featName}.`;
  }
  return `Ajuste en ${featName} respecto al periodo previo.`;
}

function inferCentroidDescriptor(centroid?: Record<string, number>): string {
  if (!centroid || Object.keys(centroid).length === 0) {
    return "Patrón conductual detectado";
  }
  const regularity = centroid.regularity_index ?? 0;
  const totalEvents = centroid.total_events ?? 0;
  const quiz = centroid.hle_freq_INTENTO_CUESTIONARIO ?? 0;
  const assign = centroid.hle_freq_ENVIO_TAREA ?? 0;
  const forum = centroid.hle_freq_PARTICIPACION_FORO ?? 0;
  const resource = centroid.hle_freq_CONSULTA_RECURSO ?? 0;

  if (totalEvents <= 3) return "Participación mínima / En riesgo";
  if (regularity >= 0.65 && (quiz + assign) >= 2 && resource >= 3) {
    return "Constante y secuencial";
  }
  if (forum >= 2 && forum >= quiz) return "Colaborativo en foros";
  if ((quiz + assign) >= resource && (quiz + assign) >= 2) {
    return "Enfoque evaluativo";
  }
  if (regularity >= 0.55) return "Estudio constante";
  if (totalEvents >= 12) return "Actividad intensa intermitente";
  return "Interacción moderada";
}

export function getClusterMeta(
  clusterId: number | string,
  centroids?: Record<string, Record<string, number>>,
): ClusterMeta {
  const numId = Number(clusterId);
  if (Number.isNaN(numId) || numId < 0) {
    return {
      id: -1,
      letter: "Atípico",
      shortName: "Perfil Atípico",
      fullLabel: "Perfil Atípico (caso especial)",
      descriptor: "Comportamiento distinto al de los grupos principales",
      color: OUTLIER_STYLE.color,
      softBg: OUTLIER_STYLE.softBg,
    };
  }
  const letter = numId < 26 ? String.fromCharCode(65 + numId) : String(numId + 1);
  const style = CLUSTER_PALETTE[numId % CLUSTER_PALETTE.length];
  const centroid = centroids?.[String(numId)];
  const descriptor = inferCentroidDescriptor(centroid);
  const shortName = `Grupo ${letter}`;
  return {
    id: numId,
    letter,
    shortName,
    fullLabel: `${shortName} — ${descriptor}`,
    descriptor,
    color: style.color,
    softBg: style.softBg,
  };
}

export function formatWindowShort(windowId: string, windowStart?: string): string {
  const weekMatch = /^(\d{4})-W(\d{2})$/.exec(windowId);
  if (weekMatch) {
    return `Sem. ${Number(weekMatch[2])}`;
  }
  if (windowId === "course" || windowId.startsWith("course")) {
    return "Curso completo";
  }
  if (/^\d{4}-\d{2}$/.test(windowId) && windowStart) {
    const dt = new Date(windowStart);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleDateString("es-MX", { month: "short", year: "2-digit", timeZone: "UTC" });
    }
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(windowId)) {
    const dt = new Date(`${windowId}T00:00:00Z`);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleDateString("es-MX", { day: "2-digit", month: "short", timeZone: "UTC" });
    }
  }
  return windowId;
}

export function formatDurationSec(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0 s";
  if (seconds < 60) return `${Math.round(seconds)} s`;
  if (seconds < 3600) {
    const mins = Math.floor(seconds / 60);
    const rem = Math.round(seconds % 60);
    return rem > 0 ? `${mins} min ${rem} s` : `${mins} min`;
  }
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.round((seconds % 3600) / 60);
  return mins > 0 ? `${hrs} h ${mins} min` : `${hrs} h`;
}

export function formatCompactNumber(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return String(value);
}

export function inferLearningStyle(
  entry: StudentWindowEntry,
  studentDfg: DfgGraphResponse | null,
): LearningStyleAssessment {
  const f = entry.features ?? {};
  const total = Math.max(1, f.total_events ?? 0);
  const resources = f.hle_freq_CONSULTA_RECURSO ?? 0;
  const forum = f.hle_freq_PARTICIPACION_FORO ?? 0;
  const evals = (f.hle_freq_ENVIO_TAREA ?? 0) + (f.hle_freq_INTENTO_CUESTIONARIO ?? 0);
  const feedback = f.hle_freq_REVISION_RETROALIMENTACION ?? 0;
  const regularity = f.regularity_index ?? 0;
  const activeDays = f.active_days ?? 0;

  const resourceRatio = resources / total;
  const forumRatio = forum / total;
  const evalRatio = evals / total;

  // Analizar dirección dominante en la ruta empírica del estudiante
  const edges = studentDfg?.edges ?? [];
  const hasResourceToEval = edges.some(
    (e) =>
      e.source === "CONSULTA_RECURSO" &&
      (e.target === "INTENTO_CUESTIONARIO" || e.target === "ENVIO_TAREA"),
  );
  const hasFeedbackLoop =
    feedback > 0 ||
    edges.some(
      (e) =>
        e.source === "REVISION_RETROALIMENTACION" || e.target === "REVISION_RETROALIMENTACION",
    );

  const evidences: string[] = [];
  if (resources > 0) {
    evidences.push(`${Math.round(resourceRatio * 100)}% de sus interacciones fueron consulta de recursos.`);
  }
  if (forum > 0) {
    evidences.push(`Registró ${Math.round(forum)} participaciones en foros (${Math.round(forumRatio * 100)}%).`);
  } else {
    evidences.push("No registró actividad en foros durante este periodo.");
  }
  if (evals > 0) {
    evidences.push(`Completó ${Math.round(evals)} acciones evaluativas (tareas o cuestionarios).`);
  }
  if (hasResourceToEval) {
    evidences.push("Su ruta muestra avance directo de lectura hacia evaluación.");
  }
  if (hasFeedbackLoop) {
    evidences.push("Revisa retroalimentación tras sus entregas o cuestionarios.");
  }

  const disclaimer =
    "Tendencia conductual observable inferida de la ruta en el LMS; no sustituye un instrumento psicométrico.";

  if ((f.total_events ?? 0) <= 2 || activeDays <= 1 && regularity < 0.25) {
    return {
      label: "Baja Participación / Riesgo",
      icon: "warning",
      color: "#D94163",
      softBg: "#FDECEF",
      confidencePct: 78,
      summary:
        "Muestra muy pocas interacciones concentradas en sesiones aisladas; conviene dar seguimiento temprano.",
      evidences,
      disclaimer,
    };
  }

  if (forumRatio >= 0.22 && forum >= 2) {
    return {
      label: "Activo-Colaborativo",
      icon: "forum",
      color: "#28AD56",
      softBg: "#E9F8EF",
      confidencePct: Math.min(95, Math.round(70 + forumRatio * 55)),
      summary:
        "Aprende contrastando ideas e interactuando en foros junto con la revisión de materiales del curso.",
      evidences,
      disclaimer,
    };
  }

  if (regularity >= 0.55 && (hasResourceToEval || resourceRatio >= 0.3)) {
    return {
      label: "Secuencial-Reflexivo",
      icon: "route",
      color: "#18529D",
      softBg: "#EEF4FC",
      confidencePct: Math.min(96, Math.round(72 + regularity * 24)),
      summary:
        "Sigue un orden paso a paso: revisa materiales teóricos antes de resolver tareas o cuestionarios.",
      evidences,
      disclaimer,
    };
  }

  if (evalRatio >= 0.35) {
    return {
      label: "Pragmático-Evaluativo",
      icon: "task_alt",
      color: "#28AD56",
      softBg: "#E9F8EF",
      confidencePct: Math.min(92, Math.round(68 + evalRatio * 45)),
      summary:
        "Se orienta rápidamente a la práctica: prioriza entregas y cuestionarios por encima de la lectura previa.",
      evidences,
      disclaimer,
    };
  }

  return {
    label: "Exploratorio / Intermitente",
    icon: "explore",
    color: "#D97706",
    softBg: "#FEF3C7",
    confidencePct: 74,
    summary:
      "Alterna entre distintas actividades sin una secuencia fija ni ritmo uniforme durante la semana.",
    evidences,
    disclaimer,
  };
}

export function buildStudentDiagnosis(
  entry: StudentWindowEntry,
  studentDfg: DfgGraphResponse | null,
  clusterDfg: DfgGraphResponse | null,
  learningStyle: LearningStyleAssessment,
  clusterShortName: string,
): StudentDiagnosis {
  const sNodes = new Set(
    (studentDfg?.nodes ?? []).filter((n) => n.kind === "activity").map((n) => n.code),
  );
  const sEdges = new Set(
    (studentDfg?.edges ?? []).map((e) => `${e.source}->${e.target}`),
  );

  // Aristas relevantes del clúster (>= 35% de soporte)
  const relevantClusterEdges = (clusterDfg?.edges ?? []).filter((e) => e.support >= 0.35);
  const relevantClusterNodes = new Set<string>();
  for (const edge of relevantClusterEdges) {
    if (edge.source_kind === "activity") relevantClusterNodes.add(edge.source);
    if (edge.target_kind === "activity") relevantClusterNodes.add(edge.target);
  }
  if (relevantClusterNodes.size === 0 && clusterDfg) {
    for (const node of clusterDfg.nodes) {
      if (node.kind === "activity") relevantClusterNodes.add(node.code);
    }
  }

  let alignmentPct = 100;
  if (relevantClusterEdges.length > 0) {
    const matchedEdges = relevantClusterEdges.filter((e) =>
      sEdges.has(`${e.source}->${e.target}`),
    ).length;
    const matchedNodes = Array.from(relevantClusterNodes).filter((c) => sNodes.has(c)).length;
    const edgeScore = matchedEdges / relevantClusterEdges.length;
    const nodeScore =
      relevantClusterNodes.size > 0 ? matchedNodes / relevantClusterNodes.size : 1;
    alignmentPct = Math.round((edgeScore * 0.65 + nodeScore * 0.35) * 100);
  } else if (entry.distance_to_centroid !== null && entry.distance_to_centroid !== undefined) {
    alignmentPct = Math.max(25, Math.min(98, Math.round(100 - entry.distance_to_centroid * 18)));
  }

  const omissions = Array.from(relevantClusterNodes)
    .filter((code) => !sNodes.has(code))
    .map((code) => formatHleName(code));

  const extraSteps = Array.from(sNodes)
    .filter((code) => !relevantClusterNodes.has(code))
    .map((code) => formatHleName(code));

  const headline =
    alignmentPct >= 75
      ? `Alta coincidencia con ${clusterShortName}`
      : alignmentPct >= 45
        ? `Coincidencia parcial con ${clusterShortName}`
        : `Ruta divergente respecto a ${clusterShortName}`;

  const parts: string[] = [];
  if (entry.transition_detected && entry.previous_cluster_id !== null && entry.previous_cluster_id !== undefined) {
    const prev = getClusterMeta(entry.previous_cluster_id).shortName;
    parts.push(`En este periodo pasó de ${prev} a ${clusterShortName}.`);
  } else {
    parts.push(`Mantiene un patrón ${learningStyle.label.toLowerCase()} dentro de ${clusterShortName}.`);
  }

  if (omissions.length > 0) {
    parts.push(`Omitió actividades habituales en su grupo: ${omissions.join(", ")}.`);
  } else if (relevantClusterNodes.size > 0) {
    parts.push("Completó todas las actividades clave esperadas en la ruta de su grupo.");
  }

  if (extraSteps.length > 0) {
    parts.push(`Además exploró pasos adicionales (${extraSteps.join(", ")}).`);
  }

  return {
    alignmentPct,
    omissions,
    extraSteps,
    headline,
    narrative: parts.join(" "),
  };
}
