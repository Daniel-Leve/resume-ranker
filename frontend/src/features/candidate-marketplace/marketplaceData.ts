import type { PublicJob } from "../../types";

export type MarketplaceSort = "NEWEST" | "OLDEST" | "TITLE";

export const previewDescription = (description?: string) => (description || "")
  .replace(/```[\s\S]*?```/g, "")
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
  .replace(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/gm, "")
  .replace(/^\s*(?:[-*+]\s+|\d+[.)]\s+)/gm, "")
  .replace(/(^|\s)[#>*_`~]+/g, "$1")
  .replace(/\*\*|__/g, "")
  .replace(/\s+/g, " ")
  .trim();

/**
 * Retains the supplied description while making common legacy inline list and
 * section separators readable by the safe Markdown renderer. It never adds
 * role requirements or renders raw HTML.
 */
export const formatJobDescription = (description?: string) => (description || "")
  .replace(/\r\n/g, "\n")
  .replace(/\s*[•▪]\s*/g, "\n- ")
  .replace(/\s+((?:About the role|Role overview|Responsibilities|Key responsibilities|Requirements|Required qualifications|Preferred qualifications)\s*:)/gi, "\n\n## $1\n")
  .trim();

export const sortMarketplaceJobs = (jobs: PublicJob[], sort: MarketplaceSort) => [...jobs].sort((left, right) => {
  if (sort === "TITLE") return left.title.localeCompare(right.title);
  const leftTime = left.created_at ? Date.parse(left.created_at) : 0;
  const rightTime = right.created_at ? Date.parse(right.created_at) : 0;
  return sort === "OLDEST" ? leftTime - rightTime : rightTime - leftTime;
});

export const jobInitials = (title: string) => title.split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
