import React, { useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Play,
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  Users,
  Award,
  AlertTriangle,
  FileCheck2,
  Sliders,
  CheckCircle2,
  ExternalLink,
  Sparkles,
} from "lucide-react";
import { recruiterApi } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Badge } from "../../components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../components/ui/table";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { EmptyState } from "../../components/shared/EmptyState";
import { formatDate } from "../../lib/utils";
import { useToast } from "../../components/ui/toast";

export const CandidatePipelinePage: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [shortlistCount, setShortlistCount] = useState<number>(5);
  const [recommendationGroup, setRecommendationGroup] = useState<"ALL" | "RECOMMENDED_SHORTLIST" | "RECOMMENDED_REJECT" | "NEEDS_REVIEW" | "PENDING">("ALL");
  const [selectedApplicationIds, setSelectedApplicationIds] = useState<string[]>([]);

  const { data: job } = useQuery({
    queryKey: ["job-detail", jobId],
    queryFn: () => recruiterApi.getJob(jobId!),
    enabled: Boolean(jobId),
  });

  const {
    data: applicationPage,
    isLoading: isLoadingApps,
    refetch: refetchApps,
    isFetching,
  } = useQuery({
    queryKey: ["recruiter-applications", jobId, { limit: 50, skip: 0 }],
    queryFn: () => recruiterApi.getApplications(jobId!),
    enabled: Boolean(jobId),
  });

  const applications = applicationPage?.applications ?? [];
  const { data: screeningResults } = useQuery({
    queryKey: ["screening-results", jobId],
    queryFn: () => recruiterApi.getScreeningResults(jobId!),
    enabled: Boolean(jobId),
    retry: false,
  });
  const rankings = new Map((screeningResults?.candidates ?? []).flatMap((candidate) =>
    candidate.application_id ? [[candidate.application_id, candidate] as const] : []
  ));
  const orderedApplications = [...applications].sort((left, right) => {
    const leftRank = rankings.get(left.application_id)?.rerank_rank;
    const rightRank = rankings.get(right.application_id)?.rerank_rank;
    if (leftRank == null && rightRank == null) return 0;
    if (leftRank == null) return 1;
    if (rightRank == null) return -1;
    return leftRank - rightRank;
  });
  const visibleApplications = orderedApplications.filter((application) => {
    if (recommendationGroup === "ALL") return true;
    if (recommendationGroup === "PENDING") return application.phase4_status !== "COMPLETED";
    if (recommendationGroup === "NEEDS_REVIEW") return application.review_status === "NEEDS_REVIEW";
    return application.recommendation === recommendationGroup;
  });
  const confirmableVisibleIds = visibleApplications
    .filter((application) => application.recommendation === "RECOMMENDED_SHORTLIST" || application.recommendation === "RECOMMENDED_REJECT")
    .map((application) => application.application_id);
  const groupCounts = {
    shortlist: applications.filter((application) => application.recommendation === "RECOMMENDED_SHORTLIST").length,
    reject: applications.filter((application) => application.recommendation === "RECOMMENDED_REJECT").length,
    review: applications.filter((application) => application.review_status === "NEEDS_REVIEW").length,
    pending: applications.filter((application) => application.phase4_status !== "COMPLETED").length,
  };

  const { data: screeningStatus } = useQuery({
    queryKey: ["screening-status", jobId],
    queryFn: () => recruiterApi.getScreeningStatus(jobId!),
    enabled: Boolean(jobId),
    refetchInterval: (query) => {
      const s = query.state.data?.screening_run_status;
      return s === "QUEUED" || s?.startsWith("RUNNING") ? 4000 : false;
    },
  });

  const runScreeningMutation = useMutation({
    mutationFn: () => recruiterApi.runScreening(jobId!, shortlistCount),
    onSuccess: (data) => {
      toast({
        title: "AI Screening Initiated",
        description: `Screening run ${data.screening_run_id || "started"}. Evaluating candidates against rubric...`,
        variant: "default",
      });
      queryClient.invalidateQueries({ queryKey: ["screening-status", jobId] });
      queryClient.invalidateQueries({ queryKey: ["recruiter-applications", jobId] });
    },
    onError: (err: any) => {
      toast({
        title: "Screening Failed",
        description: err.message || "Could not trigger screening run.",
        variant: "destructive",
      });
    },
  });

  const resumePhase4Mutation = useMutation({
    mutationFn: () => recruiterApi.resumePhase4(jobId!, screeningResults!.screening_run_id),
    onSuccess: () => {
      toast({ title: "Assessment queued", description: "Phase 4 will reuse the completed ranking; retrieval and reranking will not run again." });
      queryClient.invalidateQueries({ queryKey: ["screening-results", jobId] });
      queryClient.invalidateQueries({ queryKey: ["screening-status", jobId] });
    },
    onError: (err: any) => toast({ title: "Could not queue assessment", description: err.message || "Try again after checking the rubric status.", variant: "destructive" }),
  });

  const batchConfirmationMutation = useMutation({
    mutationFn: () => recruiterApi.confirmRecommendationBatch(jobId!, screeningResults!.screening_run_id, selectedApplicationIds),
    onSuccess: (result) => {
      toast({
        title: `${result.confirmed_count} decision${result.confirmed_count === 1 ? "" : "s"} confirmed`,
        description: result.failed_count ? `${result.failed_count} selection${result.failed_count === 1 ? "" : "s"} could not be confirmed.` : "Candidate-facing feedback was published only for confirmed rejections with available feedback.",
        variant: result.failed_count ? "destructive" : "default",
      });
      setSelectedApplicationIds([]);
      queryClient.invalidateQueries({ queryKey: ["recruiter-applications", jobId] });
      queryClient.invalidateQueries({ queryKey: ["screening-results", jobId] });
    },
    onError: (err: any) => toast({ title: "Batch confirmation failed", description: err.message || "No decisions were confirmed.", variant: "destructive" }),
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

  const reviewQueueCount = applications.filter((a) => a.review_status === "NEEDS_REVIEW").length;

  return (
    <div className="space-y-6">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => navigate("/recruiter/jobs")}
        className="text-slate-600 hover:text-slate-900 -ml-2"
      >
        <ArrowLeft className="h-4 w-4 mr-2" />
        Back to Jobs
      </Button>

      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Candidate Pipeline: {job?.title || jobId}
            </h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Track retrieval, semantic relevance, independent rubric assessment, and recruiter decisions separately.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate(`/recruiter/jobs/${jobId}/rubric`)}
            className="text-slate-700 text-xs"
          >
            <Sliders className="h-3.5 w-3.5 mr-1 text-slate-500" />
            Rubric Studio
          </Button>

          {reviewQueueCount > 0 && (
            <Button
              size="sm"
              onClick={() => navigate(`/recruiter/jobs/${jobId}/review-queue`)}
              className="bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs"
            >
              <AlertTriangle className="h-3.5 w-3.5 mr-1" />
              Review Queue ({reviewQueueCount})
            </Button>
          )}
          {screeningResults?.screening_run_id && ["NOT_STARTED", "FAILED", "PAUSED_BUDGET", "AWAITING_RUBRIC_APPROVAL"].includes(screeningResults.phase4_status || "") && (
            <Button
              variant="outline"
              size="sm"
              disabled={resumePhase4Mutation.isPending || screeningResults.phase4_status === "AWAITING_RUBRIC_APPROVAL"}
              onClick={() => resumePhase4Mutation.mutate()}
              className="text-xs"
            >
              {resumePhase4Mutation.isPending ? "Queuing assessment…" : "Start rubric assessment"}
            </Button>
          )}
        </div>
      </div>

      {/* Screening Execution Bar */}
      <Card className="border-indigo-100 bg-gradient-to-r from-indigo-50/50 via-white to-slate-50 border shadow-sm">
        <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                Automated Screening Engine
              </h3>
              <p className="text-xs text-slate-500">
                Starts retrieval and semantic ranking, then queues bounded rubric assessment when an approved rubric is available.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="pipelineShortlist" className="text-xs font-semibold text-slate-600">
                Top N:
              </label>
              <Input
                id="pipelineShortlist"
                type="number"
                min={1}
                max={20}
                value={shortlistCount}
                onChange={(e) => setShortlistCount(parseInt(e.target.value, 10) || 5)}
                className="w-16 h-9 text-xs"
                disabled={runScreeningMutation.isPending}
              />
            </div>

            <Button
              onClick={() => runScreeningMutation.mutate()}
              disabled={runScreeningMutation.isPending}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs h-9 px-4 shadow-sm"
            >
              {runScreeningMutation.isPending ? (
                <div className="flex items-center gap-1.5">
                  <LoadingSpinner size="sm" className="text-white" />
                  <span>Screening...</span>
                </div>
              ) : (
                <span className="flex items-center gap-1.5">
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Run AI Screening
                </span>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Candidates Leaderboard */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            Applicants & Leaderboard ({applications.length})
          </h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => refetchApps()}
            disabled={isFetching}
            className="text-xs text-slate-500"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2" aria-label="Application recommendation groups">
          {([
            ["ALL", `All applicants (${applications.length})`],
            ["RECOMMENDED_SHORTLIST", `Recommended shortlist (${groupCounts.shortlist})`],
            ["RECOMMENDED_REJECT", `Recommended rejection (${groupCounts.reject})`],
            ["NEEDS_REVIEW", `Needs review (${groupCounts.review})`],
            ["PENDING", `Assessment pending (${groupCounts.pending})`],
          ] as const).map(([group, label]) => (
            <Button key={group} size="sm" variant={recommendationGroup === group ? "default" : "outline"} onClick={() => {
              setRecommendationGroup(group);
              setSelectedApplicationIds([]);
            }} className="text-xs">
              {label}
            </Button>
          ))}
          {selectedApplicationIds.length > 0 && (
            <Button
              size="sm"
              disabled={!screeningResults?.screening_run_id || batchConfirmationMutation.isPending}
              onClick={() => {
                if (window.confirm(`Confirm the stored recommendations for ${selectedApplicationIds.length} selected application(s)? This records final recruiter decisions.`)) {
                  batchConfirmationMutation.mutate();
                }
              }}
              className="ml-auto text-xs"
            >
              {batchConfirmationMutation.isPending ? "Confirming…" : `Confirm ${selectedApplicationIds.length} recommendation${selectedApplicationIds.length === 1 ? "" : "s"}`}
            </Button>
          )}
        </div>

        {isLoadingApps ? (
          <div className="py-24 flex justify-center">
            <LoadingSpinner size="lg" text="Retrieving candidates and screening scores..." />
          </div>
        ) : applications.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No applicants yet"
            description="No candidates have applied to this requisition yet. Share the job link or wait for submissions."
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-50/80">
                <TableRow>
                  <TableHead className="w-10 text-center">
                    <input
                      type="checkbox"
                      aria-label="Select all confirmable applications in this group"
                      checked={confirmableVisibleIds.length > 0 && confirmableVisibleIds.every((id) => selectedApplicationIds.includes(id))}
                      onChange={(event) => setSelectedApplicationIds(event.target.checked ? confirmableVisibleIds : [])}
                    />
                  </TableHead>
                  <TableHead className="w-16 text-center">Rank</TableHead>
                  <TableHead className="w-[30%]">Candidate</TableHead>
                  <TableHead>Semantic relevance score</TableHead>
                  <TableHead>Recommendation</TableHead>
                  <TableHead>Assessment</TableHead>
                  <TableHead>Strengths Preview</TableHead>
                  <TableHead className="text-right">Deep Dive</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleApplications.map((cand) => {
                  const ranking = rankings.get(cand.application_id);
                  const assessmentReport = ranking?.hr_report || cand.hr_report;
                  const recommendationReason = ranking?.recommendation_reason || cand.recommendation_reason || ranking?.reconciliation?.reason || cand.reconciliation?.reason;
                  const isConfirmable = cand.recommendation === "RECOMMENDED_SHORTLIST" || cand.recommendation === "RECOMMENDED_REJECT";
                  return (
                  <TableRow key={cand.application_id} className="hover:bg-slate-50/50">
                    <TableCell className="text-center">
                      <input
                        type="checkbox"
                        aria-label={`Select ${cand.candidate_name} for confirmation`}
                        disabled={!isConfirmable}
                        checked={selectedApplicationIds.includes(cand.application_id)}
                        onChange={(event) => setSelectedApplicationIds((selected) => event.target.checked
                          ? [...selected, cand.application_id]
                          : selected.filter((id) => id !== cand.application_id))}
                      />
                    </TableCell>
                    <TableCell className="text-center font-bold text-slate-700 text-sm">
                      {ranking?.rerank_rank ?? "Not ranked"}
                    </TableCell>
                    <TableCell className="font-medium text-slate-900">
                      <div>
                        <div className="font-bold text-slate-900">{cand.candidate_name}</div>
                        <div className="text-xs font-mono text-slate-400 mt-0.5">
                          ID: {cand.candidate_id?.slice(0, 16)}...
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm font-mono">
                          {ranking?.rerank_score ?? "Not evaluated"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {cand.recommendation === "RECOMMENDED_SHORTLIST" ? <Badge variant="success">Recommended shortlist</Badge>
                        : cand.recommendation === "RECOMMENDED_REJECT" ? <Badge variant="secondary">Recommended rejection</Badge>
                        : cand.review_status === "NEEDS_REVIEW" ? <Badge variant="warning">Needs review</Badge>
                        : <Badge variant="secondary">Not available</Badge>}
                    </TableCell>
                    <TableCell>
                      <span className="text-xs text-slate-600">
                        {cand.phase4_status === "COMPLETED" ? "Completed"
                          : cand.phase4_status === "AWAITING_RUBRIC_APPROVAL" ? "Awaiting rubric approval"
                          : cand.phase4_status === "PAUSED_BUDGET" ? "Paused for budget"
                          : cand.phase4_status === "RUNNING" || cand.phase4_status === "QUEUED" ? "In progress"
                          : "Not started"}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600 max-w-xs truncate">
                      {assessmentReport?.strengths?.length ? (
                        <span>{assessmentReport.strengths.slice(0, 2).join(" • ")}</span>
                      ) : assessmentReport?.gaps?.length ? (
                        <span>{assessmentReport.gaps.slice(0, 2).join(" • ")}</span>
                      ) : ranking?.explanation?.evidence_gaps?.length ? (
                        <span>{ranking.explanation.evidence_gaps.slice(0, 2).join(" • ")}</span>
                      ) : recommendationReason ? (
                        <span title={recommendationReason}>{recommendationReason}</span>
                      ) : (
                        <span className="text-slate-400 italic">Assessment evidence not available</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        onClick={() =>
                          navigate(`/recruiter/jobs/${jobId}/candidates/${cand.application_id}`)
                        }
                        className="bg-slate-900 hover:bg-indigo-600 text-white font-medium text-xs transition-colors"
                      >
                        Deep Dive
                        <ArrowRight className="h-3 w-3 ml-1" />
                      </Button>
                    </TableCell>
                  </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
};
