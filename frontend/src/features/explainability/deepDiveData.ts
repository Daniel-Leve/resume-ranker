import type { CandidateApplication, CandidateReport, CriteriaEvaluation, ScreeningCandidate } from "../../types";

export interface CriterionView {
  id: string;
  requirement: string;
  type?: string;
  status?: string;
  quote?: string;
  explanation?: string;
  sections?: string[];
  weight?: number;
}

export function selectCandidateReport(application: CandidateApplication, ranking?: ScreeningCandidate, loaded?: CandidateReport): CandidateReport | undefined {
  if (application.hr_report) return application.hr_report;
  if (ranking?.hr_report) return ranking.hr_report;
  if (!loaded) return undefined;
  if (loaded.application_id && loaded.application_id !== application.application_id) return undefined;
  if (loaded.candidate_id && application.candidate_id && loaded.candidate_id !== application.candidate_id) return undefined;
  return loaded;
}

export function criteriaForReport(report?: CandidateReport): CriterionView[] {
  if (!report) return [];
  if (report.criteria_evaluations?.length) return report.criteria_evaluations.map((item: CriteriaEvaluation, index) => ({
    id: item.criterion_id || `C${index + 1}`,
    requirement: item.title || item.criterion_id || "Criterion",
    type: item.type,
    status: item.status,
    quote: item.evidence_quote,
    explanation: item.reasoning,
  }));
  return (report.match_matrix || []).map((item, index) => ({
    id: item.criterion_id || `C${index + 1}`,
    requirement: item.description,
    type: item.type,
    status: item.status,
    quote: item.quotes?.[0],
    sections: item.sections,
    weight: item.weight,
  }));
}

export function criterionStatusLabel(status?: string) {
  return ({ met: "Met", partial: "Partially supported", not_evidenced: "Insufficient evidence", not_evaluated: "Not evaluated" } as Record<string, string>)[status || ""] || "Not evaluated";
}

export function candidateInitials(name?: string) {
  return (name || "Candidate").trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}
