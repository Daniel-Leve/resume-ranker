export interface Job {
  job_id: string;
  tenant_id?: string;
  tenant_name?: string;
  title: string;
  location?: string;
  description: string;
  status: "OPEN" | "ACTIVE" | "CLOSED" | "ARCHIVED" | string;
  created_at: string;
  application_count?: number;
  final_shortlisted_candidates_count?: number;
  rubric_status?: "NONE" | "DRAFT" | "APPROVED" | string;
  rubric?: Rubric;
}

export interface Criterion {
  criterion_id: string;
  title?: string;
  description: string;
  type: "must" | "nice" | "must_have" | "nice_to_have" | string;
  weight: number;
  keywords?: string[];
}

export type RubricCriterion = Criterion;

export interface Rubric {
  job_id: string;
  tenant_id: string;
  version: string;
  status: "DRAFT" | "APPROVED";
  criteria: Criterion[];
  approved_at?: string;
  approved_by_sub?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CandidateApplication {
  application_id: string;
  job_id: string;
  job_title?: string;
  location?: string;
  tenant_name?: string;
  candidate_id?: string;
  candidate_name: string;
  status: string;
  decision?: string;
  phase1_status?: string;
  phase2_status?: string;
  phase3_status?: string;
  phase4_status?: string;
  created_at: string;
  updated_at?: string;
  has_feedback?: boolean;
  score?: number;
  rank?: number;
  s3_resume_key?: string;
  strengths?: string[];
  gaps?: string[];
  flag_reasons?: string[];
}

export interface CandidateFeedback {
  application_id: string;
  job_id: string;
  candidate_name?: string;
  decision: "SHORTLISTED" | "REJECTED" | "NEEDS_REVIEW" | "PENDING" | string;
  status?: string;
  message?: string;
  strengths?: string[];
  gaps?: string[];
  recommendations?: string[];
}

export interface ReviewQueueItem {
  review_id: string;
  job_id: string;
  application_id: string;
  candidate_id: string;
  candidate_name: string;
  status: "NEEDS_REVIEW" | "PROMOTED" | "CONFIRMED_REJECT" | "FIXED_RUBRIC" | string;
  reason: string;
  score?: number;
  flag_reasons?: string[];
  evidence_excerpt?: string;
  created_at: string;
  reviewer_notes?: string;
}

export interface CriteriaEvaluation {
  criterion_id: string;
  title?: string;
  type?: "must" | "nice" | "must_have" | "nice_to_have" | string;
  score?: number;
  evidence_quote?: string;
  reasoning?: string;
}

export interface CandidateReport {
  candidate_id: string;
  application_id?: string;
  candidate_name: string;
  job_id: string;
  rerank_rank?: number;
  rerank_score?: number;
  final_score?: number;
  decision?: string;
  match_matrix?: Array<{
    criterion_id: string;
    description: string;
    type: "must" | "nice" | string;
    weight: number;
    status: string;
    quotes: string[];
    sections: string[];
  }>;
  criteria_evaluations?: CriteriaEvaluation[];
  strengths?: string[];
  gaps?: string[];
  risks?: string[];
  interview_questions?: Array<any>;
}

export interface TenantMember {
  user_sub: string;
  tenant_id: string;
  role: "ADMIN" | "MEMBER";
  created_at?: string;
}

export interface UserProfile {
  user_sub: string;
  email: string;
  username: string;
  tenants: Array<{
    tenant_id: string;
    name: string;
    role: "ADMIN" | "MEMBER";
    status: string;
  }>;
}
