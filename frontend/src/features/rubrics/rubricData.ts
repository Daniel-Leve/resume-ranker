import type { Criterion } from "../../types";

export function criterionId(criterion: Criterion) {
  return criterion.id || criterion.criterion_id || "Criterion";
}

export function isMustHave(criterion: Criterion) {
  return criterion.type === "must" || criterion.type === "must_have" || criterion.type === "MUST_HAVE";
}

export function weightSummary(criteria: Criterion[]) {
  return criteria.reduce((summary, criterion) => {
    const weight = Number.isFinite(criterion.weight) ? criterion.weight : 0;
    summary.total += weight;
    if (isMustHave(criterion)) summary.must += weight;
    else summary.preferred += weight;
    return summary;
  }, { total: 0, must: 0, preferred: 0 });
}

/** Mirrors the current approval payload constraints without inventing a total-weight rule. */
export function validateDraftCriteria(criteria: Criterion[]) {
  if (criteria.length < 1) return "At least one criterion is required.";
  if (criteria.length > 12) return "A rubric can contain at most 12 criteria.";
  const ids = new Set<string>();
  for (const criterion of criteria) {
    const id = criterionId(criterion);
    if (!id || id === "Criterion" || !criterion.description.trim() || !(criterion.how_to_verify || criterion.verification_guidance || "").trim()) {
      return "Every criterion needs an identifier, requirement description, and verification guidance.";
    }
    if (ids.has(id)) return "Criterion identifiers must be unique.";
    ids.add(id);
    if (!Number.isFinite(criterion.weight) || criterion.weight < 0 || criterion.weight > 1) return "Each criterion weight must be between 0% and 100%.";
    if (criterion.type !== "must" && criterion.type !== "nice") return "Criteria must be classified as must-have or preferred.";
  }
  if (weightSummary(criteria).total <= 0) return "The combined criterion weight must be greater than zero.";
  return undefined;
}

export function nextCriterionId(criteria: Criterion[]) {
  const highest = criteria.reduce((max, criterion) => {
    const match = criterionId(criterion).match(/(\d+)$/);
    return Math.max(max, match ? Number(match[1]) : 0);
  }, 0);
  return `c${highest + 1}`;
}
