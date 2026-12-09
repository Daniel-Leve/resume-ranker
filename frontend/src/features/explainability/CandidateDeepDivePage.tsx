import React, { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  FileText,
  Download,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  TrendingUp,
  ShieldAlert,
  MessageSquare,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import { recruiterApi } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { EmptyState } from "../../components/shared/EmptyState";
import { useToast } from "../../components/ui/toast";

export const CandidateDeepDivePage: React.FC = () => {
  const { jobId, candidateId } = useParams<{ jobId: string; candidateId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState("criteria");

  // Fetch HR Report
  const {
    data: loadedReport,
    isLoading: isLoadingReport,
  } = useQuery({
    queryKey: ["candidate-report", jobId, candidateId],
    queryFn: () => recruiterApi.getCandidateReport(jobId!, candidateId!),
    enabled: Boolean(jobId && candidateId),
  });

  // The Phase 4 report is additive. A missing report must not hide the real
  // application and Phase 2/3 provenance that recruiters are already allowed
  // to inspect. candidateId is an application ID in the current route.
  const { data: application, isLoading: isLoadingApplication } = useQuery({
    queryKey: ["recruiter-application", jobId, candidateId],
    queryFn: () => recruiterApi.getApplication(jobId!, candidateId!),
    enabled: Boolean(jobId && candidateId),
    retry: false,
  });
  const { data: screeningResults } = useQuery({
    queryKey: ["screening-results", jobId],
    queryFn: () => recruiterApi.getScreeningResults(jobId!),
    enabled: Boolean(jobId),
    retry: false,
  });
  const ranking = screeningResults?.candidates?.find(
    (candidate) => candidate.application_id === candidateId || candidate.candidate_id === candidateId,
  );
  const report = loadedReport || application?.hr_report || ranking?.hr_report || (application ? {
    candidate_id: application.candidate_id || candidateId || "",
    application_id: application.application_id,
    candidate_name: application.candidate_name,
    job_id: jobId || "",
    rerank_rank: ranking?.rerank_rank,
    rerank_score: ranking?.rerank_score,
    decision: application.decision,
    recommendation: application.recommendation,
    recommendation_reason: application.recommendation_reason,
    reconciliation: application.reconciliation,
    match_matrix: [],
    criteria_evaluations: [],
    strengths: [],
    gaps: [],
    risks: [],
    interview_questions: [],
  } : undefined);

  // Fetch Presigned S3 PDF URL
  const { data: resumeData, isLoading: isLoadingResume } = useQuery({
    queryKey: ["resume-url", jobId, candidateId],
    queryFn: () => recruiterApi.getResumeDownloadUrl(jobId!, candidateId!),
    enabled: Boolean(jobId && candidateId),
    retry: false,
  });

  // Action mutation for Promote/Reject
  const actionMutation = useMutation({
    mutationFn: ({ action, notes }: { action: "promote" | "confirm_reject"; notes?: string }) =>
      recruiterApi.takeReviewAction(jobId!, candidateId!, action, notes),
    onSuccess: (_, variables) => {
      toast({
        title: variables.action === "promote" ? "Candidate Promoted" : "Candidate Rejected",
        description: "The evaluation decision was recorded.",
        variant: "default",
      });
      queryClient.invalidateQueries({ queryKey: ["candidate-report", jobId, candidateId] });
      queryClient.invalidateQueries({ queryKey: ["recruiter-applications", jobId] });
    },
    onError: (err: any) => {
      toast({
        title: "Action Failed",
        description: err.message || "Failed to submit review action.",
        variant: "destructive",
      });
    },
  });

  const getDecisionBadge = (decision?: string) => {
    switch (decision) {
      case "SHORTLISTED":
        return <Badge variant="success">Shortlisted</Badge>;
      case "NEEDS_REVIEW":
        return <Badge variant="warning">Needs Review</Badge>;
      case "REJECTED":
        return <Badge variant="destructive">Rejected</Badge>;
      default:
        return <Badge variant="secondary">Undecided</Badge>;
    }
  };

  const criteriaList =
    report?.criteria_evaluations ||
    (report?.match_matrix || []).map((m) => ({
      criterion_id: m.criterion_id,
      title: m.description || m.criterion_id,
      type: m.type,
      status: m.status,
      score: undefined,
      evidence_quote: (m.quotes && m.quotes[0]) || undefined,
      reasoning: m.status ? `Evaluation status: ${m.status}` : undefined,
    }));

  const criterionStatus = (status?: string) => {
    switch (status) {
      case "met": return "Met";
      case "partial": return "Partially supported";
      case "not_evidenced": return "Insufficient evidence";
      default: return "Not assessed";
    }
  };

  return (
    <div className="space-y-6">
      {/* Navigation & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(`/recruiter/jobs/${jobId}/candidates`)}
            className="text-slate-600 hover:text-slate-900 -ml-2"
          >
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            Back to Pipeline
          </Button>
          <div className="h-4 w-px bg-slate-300" />
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Candidate Deep Dive: {report?.candidate_name || candidateId}
            </h1>
            <p className="text-xs text-slate-500 font-mono">ID: {candidateId}</p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {report?.decision === "NEEDS_REVIEW" && (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={actionMutation.isPending}
                onClick={() => {
                  const notes = window.prompt("Reason for rejection:") || undefined;
                  actionMutation.mutate({ action: "confirm_reject", notes });
                }}
                className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 text-xs"
              >
                Confirm Reject
              </Button>
              <Button
                size="sm"
                disabled={actionMutation.isPending}
                onClick={() => {
                  const notes = window.prompt("Promotion justification:") || undefined;
                  actionMutation.mutate({ action: "promote", notes });
                }}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs shadow-sm"
              >
                Promote to Shortlist
              </Button>
            </>
          )}

          {resumeData?.download_url && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => window.open(resumeData.download_url, "_blank")}
              className="text-xs text-slate-700"
            >
              <Download className="h-3.5 w-3.5 mr-1" />
              Download Resume PDF
            </Button>
          )}
        </div>
      </div>

      {isLoadingReport || isLoadingApplication ? (
        <div className="py-24 flex justify-center">
          <LoadingSpinner size="lg" text="Analyzing candidate evidence and rubric scores..." />
        </div>
      ) : !report ? (
        <EmptyState
          title="Candidate details unavailable"
          description="Could not locate this application in the selected job."
          actionLabel="Back to Pipeline"
          onAction={() => navigate(`/recruiter/jobs/${jobId}/candidates`)}
        />
      ) : (
        /* Split-Screen Workspace */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Pane: Resume Viewer (5 cols) */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col h-[780px]">
            <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <FileText className="h-4 w-4 text-indigo-600" />
                <span>Original Resume Document</span>
              </div>
              {resumeData?.download_url && (
                <a
                  href={resumeData.download_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                >
                  Popout
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            <div className="flex-1 bg-slate-100 flex items-center justify-center overflow-hidden">
              {resumeData?.download_url ? (
                <iframe
                  src={resumeData.download_url}
                  className="w-full h-full border-0"
                  title="Candidate Resume"
                />
              ) : (
                <div className="text-center p-8 space-y-3">
                  <FileText className="h-12 w-12 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">
                    PDF Document Preview
                  </p>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto">
                    Presigned URL is loading or direct download is available via the header button.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right Pane: Evidence-Grounded HR Assessment (7 cols) */}
          <div className="lg:col-span-7 space-y-5">
            {/* Summary Scorecard */}
            <Card className="border-slate-200/80 shadow-sm">
              <CardContent className="p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                  <div className="space-y-1">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Rubric assessment score
                    </span>
                    <div className="flex items-center gap-3">
                      {getDecisionBadge(report.decision)}
                      {report.rerank_rank && (
                        <span className="text-xs text-slate-500">
                          Rank #{report.rerank_rank}
                        </span>
                      )}
                    </div>
                    {(report.recommendation_reason || report.reconciliation?.reason) && (
                      <p className="text-xs text-slate-600 max-w-xl">
                        <span className="font-semibold text-slate-700">Recommendation basis: </span>
                        {report.recommendation_reason || report.reconciliation?.reason}
                      </p>
                    )}
                  </div>

                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-extrabold text-slate-900 font-mono">
                      {report.final_score != null ? Math.round(report.final_score) : "—"}
                    </span>
                    <span className="text-xs text-slate-400 font-semibold">/ 100</span>
                  </div>
                </div>

                <div className="pt-4 grid grid-cols-3 gap-4 text-center">
                  <div className="p-2.5 rounded-lg bg-slate-50">
                    <span className="text-[11px] text-slate-500 font-medium block">
                      Criteria Assessed
                    </span>
                    <span className="text-lg font-bold text-slate-800">
                      {criteriaList.length}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-emerald-50">
                    <span className="text-[11px] text-emerald-700 font-medium block">
                      Strengths
                    </span>
                    <span className="text-lg font-bold text-emerald-800">
                      {report.strengths?.length || 0}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-amber-50">
                    <span className="text-[11px] text-amber-700 font-medium block">
                      Requirement Gaps
                    </span>
                    <span className="text-lg font-bold text-amber-800">
                      {report.gaps?.length || 0}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Assessment Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="grid grid-cols-4 w-full bg-slate-100 p-1 rounded-xl">
                <TabsTrigger value="criteria" className="text-xs">
                  Criteria Match ({criteriaList.length})
                </TabsTrigger>
                <TabsTrigger value="strengths" className="text-xs">
                  Strengths ({report.strengths?.length || 0})
                </TabsTrigger>
                <TabsTrigger value="gaps" className="text-xs">
                  Gaps & Risks ({report.gaps?.length || 0})
                </TabsTrigger>
                <TabsTrigger value="questions" className="text-xs">
                  Questions ({report.interview_questions?.length || 0})
                </TabsTrigger>
              </TabsList>

              {/* Tab: Criteria Breakdown */}
              <TabsContent value="criteria" className="space-y-4 pt-4">
                {criteriaList.length > 0 ? (
                  criteriaList.map((evalItem, idx: number) => (
                    <Card key={idx} className="border-slate-200/80 shadow-sm">
                      <CardHeader className="p-4 pb-2">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <CardTitle className="text-sm font-bold text-slate-900">
                              {evalItem.title || evalItem.criterion_id}
                            </CardTitle>
                            <Badge
                              variant={evalItem.type === "must_have" || evalItem.type === "must" ? "destructive" : "secondary"}
                              className="text-[10px] mt-1"
                            >
                              {evalItem.type === "must_have" || evalItem.type === "must" ? "Must-Have" : "Nice-to-Have"}
                            </Badge>
                          </div>
                          <div className="text-right">
                            <Badge variant={evalItem.status === "met" ? "success" : evalItem.status === "partial" ? "warning" : "secondary"}>
                              {criterionStatus(evalItem.status)}
                            </Badge>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="p-4 pt-2 space-y-2">
                        {evalItem.evidence_quote ? (
                          <div className="bg-slate-50 border-l-2 border-indigo-500 p-2.5 rounded-r-md text-xs text-slate-700 italic">
                            "{evalItem.evidence_quote}"
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 italic">
                            No direct quote extracted for this criterion.
                          </p>
                        )}
                        {evalItem.reasoning && (
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {evalItem.reasoning}
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  ))
                ) : (
                  <EmptyState
                    title={application?.phase4_status === "NOT_STARTED" ? "Assessment not started" : "No criteria evaluations recorded"}
                    description={application?.phase4_status === "NOT_STARTED"
                      ? "Semantic-ranking details remain available while rubric assessment has not started."
                      : "No rubric assessment details are available for this application yet."}
                  />
                )}
              </TabsContent>

              {/* Tab: Strengths */}
              <TabsContent value="strengths" className="space-y-3 pt-4">
                {report.strengths && report.strengths.length > 0 ? (
                  <Card className="border-emerald-200 bg-emerald-50/20">
                    <CardContent className="p-5 space-y-3">
                      {report.strengths.map((str, idx) => (
                        <div key={idx} className="flex items-start gap-2.5 text-sm text-slate-800">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{str}</span>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                ) : (
                  <EmptyState title="No strengths logged" description="No standout strengths identified." />
                )}
              </TabsContent>

              {/* Tab: Gaps & Risks */}
              <TabsContent value="gaps" className="space-y-4 pt-4">
                {report.gaps && report.gaps.length > 0 && (
                  <Card className="border-rose-200 bg-rose-50/20">
                    <CardHeader className="p-4 pb-2">
                      <CardTitle className="text-xs uppercase tracking-wider font-bold text-rose-800">
                        Qualification Gaps
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-0 space-y-2">
                      {report.gaps.map((gap, idx) => (
                        <div key={idx} className="flex items-start gap-2 text-sm text-slate-800">
                          <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0 mt-1.5" />
                          <span>{gap}</span>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}

                {report.risks && report.risks.length > 0 && (
                  <Card className="border-amber-200 bg-amber-50/20">
                    <CardHeader className="p-4 pb-2">
                      <CardTitle className="text-xs uppercase tracking-wider font-bold text-amber-800">
                        Identified Risks & Red Flags
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-0 space-y-2">
                      {report.risks.map((risk, idx) => (
                        <div key={idx} className="flex items-start gap-2 text-sm text-slate-800">
                          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                          <span>{risk}</span>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              {/* Tab: Interview Questions */}
              <TabsContent value="questions" className="space-y-3 pt-4">
                {report.interview_questions && report.interview_questions.length > 0 ? (
                  <Card className="border-indigo-100 bg-indigo-50/20">
                    <CardHeader className="p-4 pb-2">
                      <CardTitle className="text-xs uppercase tracking-wider font-bold text-indigo-900">
                        AI-Generated Deep Dive Questions
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-0 space-y-3">
                      {report.interview_questions.map((q: any, idx: number) => {
                        const questionText = typeof q === "string" ? q : q?.question || "";
                        const purposeText = typeof q === "object" ? q?.purpose : undefined;
                        return (
                          <div key={idx} className="p-3 bg-white rounded-lg border border-indigo-100 text-xs text-slate-800 flex items-start gap-2.5">
                            <MessageSquare className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                            <div>
                              <p className="font-semibold">{questionText}</p>
                              {purposeText && (
                                <p className="text-[11px] text-slate-500 mt-1">
                                  <strong>Target:</strong> {purposeText}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </CardContent>
                  </Card>
                ) : (
                  <EmptyState title="No interview questions" description="No questions generated yet." />
                )}
              </TabsContent>
            </Tabs>
          </div>
        </div>
      )}
    </div>
  );
};
