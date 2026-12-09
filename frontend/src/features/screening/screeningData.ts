import type { CandidateApplication, ScreeningCandidate, ScreeningRun } from "../../types";

export type RecommendationFilter = "ALL" | "RECOMMENDED_SHORTLIST" | "RECOMMENDED_REJECT" | "NEEDS_REVIEW" | "PENDING";

export interface ScreeningRow {
  application: CandidateApplication;
  screeningCandidate?: ScreeningCandidate;
  rank?: number;
  semanticScore?: number;
  assessmentScore?: number;
  recommendation?: string;
  recommendationReason?: string;
  assessmentStatus?: string;
}

const undecided = (decision?: string) => !decision || decision === "UNDECIDED";

export const isUnresolvedReview = (application: CandidateApplication) =>
  application.review_status === "NEEDS_REVIEW" && undecided(application.decision);

export const isConfirmable = (row: ScreeningRow) =>
  undecided(row.application.decision)
  && row.application.phase4_status === "COMPLETED"
  && (row.recommendation === "RECOMMENDED_SHORTLIST" || row.recommendation === "RECOMMENDED_REJECT");

export function createScreeningRows(applications: CandidateApplication[], run?: ScreeningRun): ScreeningRow[] {
  const byApplicationId = new Map(
    (run?.candidates ?? [])
      .filter((candidate) => Boolean(candidate.application_id))
      .map((candidate) => [candidate.application_id!, candidate]),
  );

  return applications
    .map((application) => {
      const candidate = byApplicationId.get(application.application_id);
      const report = candidate?.hr_report || application.hr_report;
      return {
        application,
        screeningCandidate: candidate,
        rank: candidate?.rerank_rank,
        semanticScore: candidate?.rerank_score,
        assessmentScore: report?.final_score,
        recommendation: candidate?.recommendation || application.recommendation,
        recommendationReason: candidate?.recommendation_reason || application.recommendation_reason || candidate?.reconciliation?.reason || application.reconciliation?.reason,
        assessmentStatus: candidate?.assessment_status || application.phase4_status,
      };
    })
    .sort((left, right) => (left.rank == null ? Number.MAX_SAFE_INTEGER : left.rank) - (right.rank == null ? Number.MAX_SAFE_INTEGER : right.rank));
}

export function filterScreeningRows(rows: ScreeningRow[], filter: RecommendationFilter) {
  if (filter === "ALL") return rows;
  if (filter === "PENDING") return rows.filter((row) => row.assessmentStatus !== "COMPLETED");
  if (filter === "NEEDS_REVIEW") return rows.filter((row) => isUnresolvedReview(row.application));
  return rows.filter((row) => row.recommendation === filter);
}

export function decisionLabel(decision?: string) {
  if (!decision || decision === "UNDECIDED") return "Undecided";
  if (decision === "SHORTLISTED") return "Shortlisted";
  if (decision === "REJECTED" || decision === "CONFIRMED_REJECT") return "Rejected";
  return decision.split("_").join(" ");
}

export function assessmentLabel(status?: string) {
  const labels: Record<string, string> = {
    COMPLETED: "Completed",
    QUEUED: "Queued",
    RUNNING: "Running",
    PAUSED_BUDGET: "Paused",
    AWAITING_RUBRIC_APPROVAL: "Awaiting rubric",
    FAILED: "Failed",
    NOT_STARTED: "Not started",
  };
  return labels[status || "NOT_STARTED"] || status || "Not started";
}
