import type { CandidateApplication, Job } from "../../types";

export type ApplicationDistributionKey =
  | "assessmentPending"
  | "awaitingDecision"
  | "shortlisted"
  | "rejected"
  | "needsReview";

export interface ApplicationDistribution {
  assessmentPending: number;
  awaitingDecision: number;
  shortlisted: number;
  rejected: number;
  needsReview: number;
}

/**
 * Keeps final recruiter decisions, unresolved review work, and assessment
 * progress separate. Every application contributes to exactly one bucket.
 */
export function getApplicationDistribution(applications: CandidateApplication[]): ApplicationDistribution {
  return applications.reduce<ApplicationDistribution>((counts, application) => {
    if (application.decision === "SHORTLISTED") {
      counts.shortlisted += 1;
    } else if (application.decision === "REJECTED") {
      counts.rejected += 1;
    } else if (application.review_status === "NEEDS_REVIEW") {
      counts.needsReview += 1;
    } else if (application.phase4_status !== "COMPLETED") {
      counts.assessmentPending += 1;
    } else {
      counts.awaitingDecision += 1;
    }
    return counts;
  }, {
    assessmentPending: 0,
    awaitingDecision: 0,
    shortlisted: 0,
    rejected: 0,
    needsReview: 0,
  });
}

export function getOpenJobs(jobs: Job[]) {
  return jobs.filter((job) => job.status === "OPEN" || job.status === "ACTIVE");
}

/** Returns undefined rather than a misleading partial organisation total. */
export function getTenantApplicationTotal(jobs: Job[]): number | undefined {
  if (jobs.some((job) => typeof job.application_count !== "number")) return undefined;
  return jobs.reduce((total, job) => total + (job.application_count ?? 0), 0);
}

export function getJobsAwaitingRubric(jobs: Job[]): Job[] {
  return getOpenJobs(jobs).filter((job) => job.rubric_status !== "APPROVED");
}

export function isCompleteApplicationPage(total: number | undefined, loaded: number) {
  return total !== undefined && total === loaded;
}
