import type { CandidateApplication } from "../../types";

export type ApplicationProcessingState = "PENDING_UPLOAD" | "UPLOADED" | "PROCESSING" | "INDEXED" | "FAILED" | "ARCHIVED";

export function getProcessingState(application: CandidateApplication): ApplicationProcessingState {
  if (application.status === "ARCHIVED") return "ARCHIVED";
  if (application.status === "FAILED" || application.phase1_status === "FAILED" || application.phase2_status === "FAILED") return "FAILED";
  if (application.status === "INDEXED" || application.phase2_status === "INDEXED") return "INDEXED";
  if (application.status === "PROCESSING" || application.phase1_status === "IN_PROGRESS" || application.phase2_status === "INDEXING") return "PROCESSING";
  if (application.status === "UPLOADED") return "UPLOADED";
  return "PENDING_UPLOAD";
}

export function getApplicationMetrics(applications: CandidateApplication[], total: number | undefined) {
  const complete = total !== undefined && total === applications.length;
  if (!complete) return { total, ready: undefined, processing: undefined, failed: undefined };
  const states = applications.map(getProcessingState);
  return {
    total,
    ready: states.filter((state) => state === "INDEXED").length,
    processing: states.filter((state) => state === "PROCESSING").length,
    failed: states.filter((state) => state === "FAILED").length,
  };
}

export function getInitials(name: string) {
  const initials = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
  return initials || "?";
}
