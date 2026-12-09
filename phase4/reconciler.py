"""
Phase 4d: Decision Reconciler.
Combines Phase 3 rerank ranking with Phase 4 blind rubric evaluation to detect false negatives,
weak evidence candidates, and route quality flags to the Human Review Queue.
"""
from __future__ import annotations

import logging
from typing import Dict, List, Optional

from phase4 import config
from phase4.schemas import (
    JobRubric,
    ReconciliationDecision,
    ResumeEvaluation,
)

logger = logging.getLogger(__name__)


def reconcile_decision(
    candidate_id: str,
    is_shortlisted: bool,
    evaluation: ResumeEvaluation,
    rubric: JobRubric,
    rerank_rank: Optional[int] = None,
    confidence_threshold: float = config.CONFIDENCE_THRESHOLD,
) -> ReconciliationDecision:
    """
    Reconcile the Phase 3 rerank decision with Phase 4 rubric results.

    A Phase 3 shortlist is a retrieval/ranking subset, not a hiring decision.
    The approved rubric determines the clear recommendation once the assessment
    is complete and reliable:

    - all verified must-haves met + in the Phase 3 subset -> shortlist;
    - verified ``not_evidenced`` finding for a must-have -> reject, unless a
      real assessment-quality exception exists;
    - partially evidenced must-haves, incomplete assessment coverage, poor
      parsing, low confidence, or unverified quotes -> human review;
    - a strong rubric result outside the Phase 3 subset remains a possible
      false-negative review case.

    This deliberately does not use weighted-score cut-offs or shortlist
    capacity as decision thresholds.
    """
    must_criteria = [c for c in rubric.criteria if c.type == "must"]
    nice_criteria = [c for c in rubric.criteria if c.type == "nice"]

    eval_by_id = {e.criterion_id: e for e in evaluation.evaluations}

    # Count must-haves
    must_total = len(must_criteria)
    must_met = sum(
        1 for c in must_criteria
        if eval_by_id.get(c.id) and eval_by_id[c.id].status == "met"
    )
    must_partial = sum(
        1 for c in must_criteria
        if eval_by_id.get(c.id) and eval_by_id[c.id].status == "partial"
    )
    must_not_evidenced = sum(
        1 for c in must_criteria
        if eval_by_id.get(c.id) and eval_by_id[c.id].status == "not_evidenced"
    )

    missing_criterion_ids = [c.id for c in rubric.criteria if c.id not in eval_by_id]

    all_must_haves_met = (must_met == must_total and must_total > 0)

    # Calculate weighted score across all criteria
    weighted_score = 0.0
    for c in rubric.criteria:
        e = eval_by_id.get(c.id)
        if e:
            if e.status == "met":
                weighted_score += c.weight * 1.0
            elif e.status == "partial":
                weighted_score += c.weight * 0.5

    flag_notes: List[str] = list(evaluation.verification_flags)
    requires_human_review = False
    reasons: List[str] = []

    # 1. Quality & Confidence Checks
    if evaluation.parse_quality == "poor":
        requires_human_review = True
        flag_notes.append("poor_parse_quality: text appears truncated or unreadable")
        reasons.append("Resume parse quality is poor.")

    min_confidence = min((e.confidence for e in evaluation.evaluations), default=1.0)
    if min_confidence < confidence_threshold:
        requires_human_review = True
        flag_notes.append(f"low_confidence: min confidence {min_confidence:.2f} < {confidence_threshold}")
        reasons.append("Model confidence is below threshold.")

    if any("unverified_quote" in f for f in evaluation.verification_flags):
        requires_human_review = True
        reasons.append("Evidence quote failed verification against raw resume text.")

    if missing_criterion_ids:
        requires_human_review = True
        flag_notes.append("incomplete_assessment: missing rubric criteria " + ", ".join(missing_criterion_ids))
        reasons.append("Assessment is incomplete for one or more rubric criteria.")

    if not must_criteria:
        requires_human_review = True
        flag_notes.append("missing_must_have_policy: approved rubric has no must-have criteria")
        reasons.append("Approved rubric has no must-have criteria for an automatic recommendation.")

    # 2. Ranking vs Rubric Alignment Checks
    if not is_shortlisted and all_must_haves_met:
        # Candidate rejected by reranker but satisfies all must-haves!
        requires_human_review = True
        flag_notes.append("possible_false_negative: rejected by rerank but all must-have criteria are met")
        reasons.append("Possible false negative: rejected candidate satisfies all must-have criteria.")

    elif must_partial:
        # Partial evidence is an ambiguous finding, not proof that a requirement
        # is absent.  A recruiter should decide whether it is sufficient.
        requires_human_review = True
        flag_notes.append("ambiguous_mandatory_evidence: one or more must-have criteria are partially evidenced")
        reasons.append("One or more must-have criteria are only partially evidenced.")

    # 3. Final Decision Synthesis
    if requires_human_review:
        decision = "HUMAN_REVIEW"
        recommendation = "NEEDS_REVIEW"
        reason = "; ".join(reasons) if reasons else "Flagged for manual review."
    else:
        decision = "AUTO"
        if all_must_haves_met and is_shortlisted:
            recommendation = "SHORTLIST"
            reason = "Clear recommendation: verified rubric evidence supports all must-have criteria."
        elif must_not_evidenced:
            recommendation = "REJECT"
            reason = "Clear recommendation: one or more must-have criteria are not evidenced in the resume."
        else:
            # With at least one must-have and complete evaluation, the only
            # remaining non-shortlist outcome is a valid not-evidenced gap.
            # This branch remains defensive should future rubric statuses add
            # new semantics without updating this reconciler.
            recommendation = "NEEDS_REVIEW"
            decision = "HUMAN_REVIEW"
            flag_notes.append("unclassified_reconciliation_state")
            reason = "Assessment outcome requires review because it cannot be classified safely."

    return ReconciliationDecision(
        decision=decision,
        recommendation=recommendation,
        reason=reason,
        flag_notes=flag_notes,
        weighted_score=round(weighted_score, 3),
        must_haves_total=must_total,
        must_haves_met=must_met,
        must_haves_partial=must_partial,
        must_haves_not_evidenced=must_not_evidenced,
    )
