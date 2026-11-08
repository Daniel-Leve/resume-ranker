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

  const { data: job } = useQuery({
    queryKey: ["job-detail", jobId],
    queryFn: () => recruiterApi.getJob(jobId!),
    enabled: Boolean(jobId),
  });

  const {
    data: applications = [],
    isLoading: isLoadingApps,
    refetch: refetchApps,
    isFetching,
  } = useQuery({
    queryKey: ["recruiter-applications", jobId],
    queryFn: () => recruiterApi.getApplications(jobId!),
    enabled: Boolean(jobId),
  });

  const { data: screeningStatus } = useQuery({
    queryKey: ["screening-status", jobId],
    queryFn: () => recruiterApi.getScreeningStatus(jobId!),
    enabled: Boolean(jobId),
    refetchInterval: (query) => {
      const s = query.state.data?.status;
      return s === "PROCESSING" || s === "RUNNING" ? 4000 : false;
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

  const reviewQueueCount = applications.filter((a) => a.decision === "NEEDS_REVIEW").length;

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
            Execute Phase 3 & 4 semantic reranking and evidence-grounded rubric evaluation.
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
                Runs Voyage AI Rerank + Evidence-grounded reconciliation on all uploaded resumes.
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
                  <TableHead className="w-16 text-center">Rank</TableHead>
                  <TableHead className="w-[30%]">Candidate</TableHead>
                  <TableHead>AI Score</TableHead>
                  <TableHead>Decision</TableHead>
                  <TableHead>Strengths Preview</TableHead>
                  <TableHead className="text-right">Deep Dive</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {applications.map((cand, idx) => (
                  <TableRow key={cand.application_id} className="hover:bg-slate-50/50">
                    <TableCell className="text-center font-bold text-slate-700 text-sm">
                      {cand.rank || idx + 1}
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
                          {cand.score != null ? Math.round(cand.score) : "—"}
                        </span>
                        {cand.score != null && (
                          <div className="w-16 h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                cand.score >= 80
                                  ? "bg-emerald-500"
                                  : cand.score >= 60
                                  ? "bg-amber-500"
                                  : "bg-rose-500"
                              }`}
                              style={{ width: `${Math.min(cand.score, 100)}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{getDecisionBadge(cand.decision)}</TableCell>
                    <TableCell className="text-xs text-slate-600 max-w-xs truncate">
                      {cand.strengths && cand.strengths.length > 0 ? (
                        <span>{cand.strengths.slice(0, 2).join(" • ")}</span>
                      ) : (
                        <span className="text-slate-400 italic">No evidence extracted yet</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        onClick={() =>
                          navigate(`/recruiter/jobs/${jobId}/candidates/${cand.candidate_id}`)
                        }
                        className="bg-slate-900 hover:bg-indigo-600 text-white font-medium text-xs transition-colors"
                      >
                        Deep Dive
                        <ArrowRight className="h-3 w-3 ml-1" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
};
