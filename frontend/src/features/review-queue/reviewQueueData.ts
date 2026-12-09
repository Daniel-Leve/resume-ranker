import type { ReviewQueueItem, ScreeningRun } from "../../types";

export const reviewFlagLabel = (flag: string) => {
  const normalized = flag.toLowerCase();
  if (normalized.includes("ambiguous_mandatory_evidence")) return "Partially supported mandatory requirement";
  if (normalized.includes("low_confidence")) return "Low assessment confidence";
  if (normalized.includes("unverified_quote")) return "Evidence could not be verified";
  return flag;
};

export const applicationIdForReview = (item: ReviewQueueItem, run?: ScreeningRun) =>
  item.application_id
  || item.payload?.application_id
  || run?.candidates?.find((candidate) => candidate.candidate_id === item.candidate_id)?.application_id;

export const candidateNameForReview = (item: ReviewQueueItem, run?: ScreeningRun) =>
  item.candidate_name
  || run?.candidates?.find((candidate) => candidate.candidate_id === item.candidate_id)?.candidate_name
  || "Candidate";

export const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
