import type { CandidateApplication } from "../../types";

export type CandidateApplicationFilter = "ALL" | "IN_PROGRESS" | "SHORTLISTED" | "NOT_SELECTED";
export type CandidateStatusTone = "indigo" | "emerald" | "slate" | "amber" | "rose";

export interface CandidateStatusPresentation {
  label: string;
  detail: string;
  tone: CandidateStatusTone;
  isFinal: boolean;
}

export type CandidateMilestoneState = "complete" | "current" | "pending" | "unavailable";
export interface CandidateMilestone { label: string; state: CandidateMilestoneState; }
export interface CandidateLatestUpdate { title: string; description: string; tone: CandidateStatusTone; }

const failed = (application: CandidateApplication) => [application.status, application.phase1_status, application.phase2_status, application.phase3_status, application.phase4_status].includes("FAILED");
const running = (application: CandidateApplication) => [application.phase3_status, application.phase4_status].some((status) => status === "RUNNING" || status === "IN_PROGRESS");
const assessmentComplete = (application: CandidateApplication) => [application.phase3_status, application.phase4_status].some((status) => status === "COMPLETED" || status === "SUCCEEDED");

export function presentCandidateApplication(application: CandidateApplication): CandidateStatusPresentation {
  if (application.decision === "SHORTLISTED") return { label: "Shortlisted", detail: "Confirmed recruiter decision", tone: "emerald", isFinal: true };
  if (application.decision === "REJECTED") return { label: "Not selected", detail: "Confirmed recruiter decision", tone: "slate", isFinal: true };
  if (failed(application)) return { label: "Application requires attention", detail: "Resume processing did not complete", tone: "rose", isFinal: false };
  if (application.status === "PENDING_UPLOAD") return { label: "Application received", detail: "Resume upload is pending", tone: "amber", isFinal: false };
  if (application.status === "UPLOADED" || application.status === "PROCESSING" || application.phase1_status === "IN_PROGRESS" || application.phase2_status === "INDEXING") return { label: "Resume processing", detail: "Your resume is being prepared", tone: "indigo", isFinal: false };
  if (running(application)) return { label: "Assessment in progress", detail: "A decision is not available yet", tone: "indigo", isFinal: false };
  if (assessmentComplete(application)) return { label: "Awaiting decision", detail: "A final recruiter decision is not available yet", tone: "amber", isFinal: false };
  if (application.phase2_status === "INDEXED" || application.status === "INDEXED") return { label: "Awaiting screening", detail: "Your resume is ready for the next step", tone: "indigo", isFinal: false };
  return { label: "Application received", detail: "No further update is available yet", tone: "indigo", isFinal: false };
}

export const isCandidateApplicationInProgress = (application: CandidateApplication) => !presentCandidateApplication(application).isFinal;
export const shouldPollCandidateApplication = (application: CandidateApplication) => !presentCandidateApplication(application).isFinal && !failed(application);

const isComplete = (value?: string) => value === "COMPLETED" || value === "SUCCEEDED";
const isRunning = (value?: string) => value === "RUNNING" || value === "IN_PROGRESS" || value === "INDEXING";

export function candidateApplicationMilestones(application: CandidateApplication): CandidateMilestone[] {
  const resumeProcessed = isComplete(application.phase1_status) || isComplete(application.phase2_status) || application.phase2_status === "INDEXED";
  const resumeState: CandidateMilestoneState = resumeProcessed ? "complete" : isRunning(application.phase1_status) || isRunning(application.phase2_status) ? "current" : application.phase1_status || application.phase2_status ? "pending" : "unavailable";
  const assessmentState: CandidateMilestoneState = isComplete(application.phase4_status) ? "complete" : isRunning(application.phase4_status) ? "current" : application.phase4_status ? "pending" : "unavailable";
  const decisionState: CandidateMilestoneState = application.decision === "SHORTLISTED" || application.decision === "REJECTED" ? "complete" : "pending";
  return [
    { label: "Application received", state: "complete" },
    { label: "Resume processed", state: resumeState },
    { label: "Assessment completed", state: assessmentState },
    { label: "Recruitment decision", state: decisionState },
  ];
}

export function latestCandidateUpdate(application: CandidateApplication): CandidateLatestUpdate {
  const status = presentCandidateApplication(application);
  if (status.label === "Shortlisted") return { title: "You have been shortlisted", description: "The recruitment team has shortlisted your application. Follow any further instructions provided by the employer.", tone: "emerald" };
  if (status.label === "Not selected") return { title: "Application not selected", description: "Your application has not been selected for this role. You can explore other opportunities and access feedback if it is available.", tone: "slate" };
  if (status.label === "Application requires attention") return { title: "Application requires attention", description: "Resume processing did not complete. No additional recovery action is available in the candidate portal at this time.", tone: "rose" };
  if (status.label === "Awaiting decision") return { title: "Awaiting a recruitment decision", description: "A final recruiter decision is not available yet. Check this page for further updates.", tone: "amber" };
  if (status.label === "Resume processing") return { title: "Resume processing", description: "Your resume is being prepared. Further recruitment updates will appear here when available.", tone: "indigo" };
  if (status.label === "Assessment in progress") return { title: "Assessment in progress", description: "A decision is not available yet. Check this page for further updates.", tone: "indigo" };
  if (status.label === "Awaiting screening") return { title: "Awaiting screening", description: "Your resume is ready for the next step. Further updates will appear here when available.", tone: "indigo" };
  return { title: "Application received", description: "Your application has been submitted successfully. Further recruitment updates will appear here when available.", tone: "indigo" };
}

export function filterCandidateApplications(applications: CandidateApplication[], filter: CandidateApplicationFilter) {
  if (filter === "ALL") return applications;
  if (filter === "SHORTLISTED") return applications.filter((application) => application.decision === "SHORTLISTED");
  if (filter === "NOT_SELECTED") return applications.filter((application) => application.decision === "REJECTED");
  return applications.filter(isCandidateApplicationInProgress);
}

export function candidateDashboardMetrics(applications: CandidateApplication[], total: number, allApplicationsLoaded: boolean) {
  if (!allApplicationsLoaded) return { total, inProgress: undefined, shortlisted: undefined, notSelected: undefined };
  return {
    total,
    inProgress: applications.filter(isCandidateApplicationInProgress).length,
    shortlisted: applications.filter((application) => application.decision === "SHORTLISTED").length,
    notSelected: applications.filter((application) => application.decision === "REJECTED").length,
  };
}

export const applicationInitials = (title?: string) => (title || "Job application").split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
