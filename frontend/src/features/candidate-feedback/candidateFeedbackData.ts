import type { CandidateApplication, CandidateFeedback } from "../../types";

export interface FeedbackSections {
  overview?: string;
  strengths: string[];
  gaps: string[];
  recommendations: string[];
  markdown?: string;
}

const cleanMarkdownLine = (line: string) => line.replace(/^\s*(?:[-*+]\s+|\d+[.)]\s+|#{1,6}\s+)/, "").replace(/\*\*|__/g, "").trim();

export function extractCandidateFeedback(feedback: CandidateFeedback): FeedbackSections {
  const markdown = feedback.feedback_markdown || feedback.feedback;
  const lines = (markdown || "").replace(/\r\n/g, "\n").split("\n");
  const headings: Record<string, string[]> = {};
  let current = "intro";
  headings[current] = [];
  for (const line of lines) {
    const heading = line.match(/^#{1,6}\s+(.+)$/);
    if (heading) {
      current = heading[1].toLowerCase();
      headings[current] ||= [];
    } else if (line.trim()) headings[current].push(cleanMarkdownLine(line));
  }
  const byHeading = (pattern: RegExp) => Object.entries(headings).filter(([heading]) => pattern.test(heading)).flatMap(([, values]) => values).filter(Boolean);
  const strengths = feedback.strengths?.filter(Boolean) || byHeading(/strength|what (?:your )?resume (?:showed|demonstrated)/i);
  const gaps = feedback.gaps?.filter(Boolean) || byHeading(/area|growth|gap|enhancement|improvement/i);
  const recommendations = feedback.recommendations?.filter(Boolean) || byHeading(/recommend|next step/i);
  const overview = feedback.what_resume_showed || byHeading(/intro|summary|feedback/i).find(Boolean);
  return { overview, strengths, gaps, recommendations, markdown: markdown || undefined };
}

export type FeedbackAvailability = "REPORT" | "SHORTLISTED" | "DECISION_PENDING" | "UNAVAILABLE";
export function feedbackAvailability(application: CandidateApplication | undefined, feedback: CandidateFeedback | undefined, feedbackErrorStatus?: number): FeedbackAvailability {
  if (feedback?.decision === "SHORTLISTED" || application?.decision === "SHORTLISTED") return "SHORTLISTED";
  if (feedback && (feedback.feedback || feedback.feedback_markdown || feedback.gaps?.length || feedback.strengths?.length || feedback.recommendations?.length || feedback.what_resume_showed)) return "REPORT";
  if (feedbackErrorStatus === 409 || application?.decision === "UNDECIDED") return "DECISION_PENDING";
  return "UNAVAILABLE";
}

export const applicationOrganization = (application?: CandidateApplication) => application?.tenant_name && application.tenant_name !== "Hiring Company" ? application.tenant_name : undefined;
