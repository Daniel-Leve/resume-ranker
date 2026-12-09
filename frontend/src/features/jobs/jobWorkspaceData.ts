import type { CandidateApplication, ScreeningCandidate } from "../../types";

export function hasCompleteApplicationScope(total: number | undefined, loaded: number) {
  return total !== undefined && total === loaded;
}

export function getAssessedApplicationCount(applications: CandidateApplication[], total: number | undefined) {
  if (!hasCompleteApplicationScope(total, applications.length)) return undefined;
  return applications.filter((application) => application.phase4_status === "COMPLETED").length;
}

export interface RecommendationDistribution {
  shortlist: number;
  rejection: number;
  needsReview: number;
  pending: number;
}

/** Latest-run recommendation categories only; they are not recruiter decisions. */
export function getRecommendationDistribution(candidates: ScreeningCandidate[] | undefined): RecommendationDistribution | undefined {
  if (!candidates) return undefined;
  return candidates.reduce<RecommendationDistribution>((counts, candidate) => {
    if (candidate.recommendation === "RECOMMENDED_SHORTLIST") counts.shortlist += 1;
    else if (candidate.recommendation === "RECOMMENDED_REJECT") counts.rejection += 1;
    else if (candidate.recommendation === "NEEDS_REVIEW") counts.needsReview += 1;
    else counts.pending += 1;
    return counts;
  }, { shortlist: 0, rejection: 0, needsReview: 0, pending: 0 });
}

export function getIndexingSummary(applications: CandidateApplication[], total: number | undefined) {
  if (!hasCompleteApplicationScope(total, applications.length)) return undefined;
  const indexed = applications.filter((application) => application.phase2_status === "INDEXED").length;
  if (total === 0) return { status: "NOT_STARTED", detail: "No applications received" };
  if (indexed === total) return { status: "COMPLETED", detail: `${indexed} of ${total} indexed` };
  if (indexed === 0) return { status: "NOT_STARTED", detail: `0 of ${total} indexed` };
  return { status: "RUNNING", detail: `${indexed} of ${total} indexed` };
}
