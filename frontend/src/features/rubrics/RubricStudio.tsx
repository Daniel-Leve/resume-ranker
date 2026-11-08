import React, { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Sparkles,
  CheckCircle2,
  Clock,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Award,
  AlertCircle,
  FileCheck2,
  Sliders,
  Scale,
} from "lucide-react";
import { recruiterApi } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "../../components/ui/card";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { EmptyState } from "../../components/shared/EmptyState";
import { useToast } from "../../components/ui/toast";
import type { RubricCriterion } from "../../types";

export const RubricStudio: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const {
    data: rubric,
    isLoading: isLoadingRubric,
    refetch: refetchRubric,
  } = useQuery({
    queryKey: ["rubric", jobId],
    queryFn: () => recruiterApi.getRubric(jobId!),
    enabled: Boolean(jobId),
    retry: false,
  });

  const { data: job } = useQuery({
    queryKey: ["job-detail", jobId],
    queryFn: () => recruiterApi.getJob(jobId!),
    enabled: Boolean(jobId),
  });

  const generateMutation = useMutation({
    mutationFn: () => recruiterApi.generateRubric(jobId!),
    onSuccess: () => {
      toast({
        title: "Rubric Generated",
        description: "AI has extracted structured criteria from the job description.",
        variant: "default",
      });
      queryClient.invalidateQueries({ queryKey: ["rubric", jobId] });
      queryClient.invalidateQueries({ queryKey: ["recruiter-jobs"] });
    },
    onError: (err: any) => {
      toast({
        title: "Generation Failed",
        description: err.message || "Failed to generate rubric.",
        variant: "destructive",
      });
    },
  });

  const approveMutation = useMutation({
    mutationFn: () => recruiterApi.approveRubric(jobId!),
    onSuccess: () => {
      toast({
        title: "Rubric Approved",
        description: "Rubric is now locked and active for automated screening.",
        variant: "default",
      });
      queryClient.invalidateQueries({ queryKey: ["rubric", jobId] });
      queryClient.invalidateQueries({ queryKey: ["recruiter-jobs"] });
    },
    onError: (err: any) => {
      toast({
        title: "Approval Failed",
        description: err.message || "Failed to approve rubric.",
        variant: "destructive",
      });
    },
  });

  const mustHaveCriteria: RubricCriterion[] =
    rubric?.criteria?.filter(
      (c) => c.type === "must" || c.type === "must_have" || c.type === "MUST_HAVE"
    ) || [];
  const niceToHaveCriteria: RubricCriterion[] =
    rubric?.criteria?.filter(
      (c) => c.type !== "must" && c.type !== "must_have" && c.type !== "MUST_HAVE"
    ) || [];

  return (
    <div className="max-w-5xl mx-auto space-y-6 py-4">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => navigate("/recruiter/jobs")}
        className="text-slate-600 hover:text-slate-900 -ml-2"
      >
        <ArrowLeft className="h-4 w-4 mr-2" />
        Back to Jobs
      </Button>

      {/* Main Studio Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-slate-400">Job: {jobId}</span>
            {rubric?.status === "APPROVED" ? (
              <Badge variant="success">Active & Approved</Badge>
            ) : rubric?.status === "DRAFT" ? (
              <Badge variant="warning">Draft - Pending Approval</Badge>
            ) : (
              <Badge variant="outline">Unconfigured</Badge>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Rubric Studio: {job?.title || "Evaluation Criteria"}
          </h1>
          <p className="text-sm text-slate-500">
            Define the objective evaluation standards and weights used by the AI engine to score applicants.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {rubric?.status === "DRAFT" && (
            <Button
              onClick={() => approveMutation.mutate()}
              disabled={approveMutation.isPending}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-sm"
            >
              <CheckCircle2 className="h-4 w-4 mr-1.5" />
              {approveMutation.isPending ? "Approving..." : "Approve & Lock Rubric"}
            </Button>
          )}

          <Button
            variant="outline"
            onClick={() => navigate(`/recruiter/jobs/${jobId}/candidates`)}
            className="text-slate-700"
          >
            Candidate Pipeline
            <ArrowRight className="h-4 w-4 ml-1.5" />
          </Button>
        </div>
      </div>

      {/* Loading state */}
      {isLoadingRubric && (
        <div className="py-24 flex justify-center">
          <LoadingSpinner size="lg" text="Loading rubric criteria..." />
        </div>
      )}

      {/* Empty State: No Rubric yet */}
      {!isLoadingRubric && (!rubric || !rubric.criteria || rubric.criteria.length === 0) && (
        <Card className="border-indigo-100 bg-gradient-to-b from-white to-indigo-50/20 shadow-md">
          <CardHeader className="text-center pt-10 pb-4">
            <div className="mx-auto h-16 w-16 bg-indigo-100 rounded-full flex items-center justify-center mb-3">
              <Sparkles className="h-8 w-8 text-indigo-600" />
            </div>
            <CardTitle className="text-2xl font-bold text-slate-900">
              No Evaluation Rubric Configured
            </CardTitle>
            <CardDescription className="text-slate-600 text-sm max-w-lg mx-auto mt-2">
              Generate an objective rubric with the AI engine. The model will parse your job requirements, determine must-have vs. nice-to-have criteria, and assign balanced weights.
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex justify-center pb-10">
            <Button
              size="lg"
              disabled={generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-8"
            >
              {generateMutation.isPending ? (
                <div className="flex items-center gap-2">
                  <LoadingSpinner size="sm" className="text-white" />
                  <span>Synthesizing Rubric from JD...</span>
                </div>
              ) : (
                <span className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4" />
                  Generate AI Rubric Now
                </span>
              )}
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Populated Rubric Breakdown */}
      {!isLoadingRubric && rubric && rubric.criteria && rubric.criteria.length > 0 && (
        <div className="space-y-8">
          {/* Must-Have Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">Must-Have Criteria</h2>
                  <Badge variant="destructive" className="text-[10px] uppercase font-bold">
                    Required
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Essential qualifications. Candidates failing these are routed to Human Review or rejected.
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-600">
                {mustHaveCriteria.length} {mustHaveCriteria.length === 1 ? "criterion" : "criteria"}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {mustHaveCriteria.map((criterion, idx) => (
                <Card key={idx} className="border-rose-100 bg-rose-50/20 shadow-sm">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-3">
                      <CardTitle className="text-base font-bold text-slate-900">
                        {criterion.title || criterion.criterion_id}
                      </CardTitle>
                      <Badge variant="outline" className="border-rose-200 text-rose-700 font-mono text-xs">
                        Weight: {Math.round(criterion.weight * 100)}%
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <p className="text-slate-600 leading-relaxed">{criterion.description}</p>
                    {criterion.keywords && criterion.keywords.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {criterion.keywords.map((kw: string, kidx: number) => (
                          <span
                            key={kidx}
                            className="bg-white border border-rose-200/80 text-rose-700 px-2 py-0.5 rounded text-[11px]"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          {/* Nice-To-Have Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">Nice-to-Have Criteria</h2>
                  <Badge variant="secondary" className="text-[10px] uppercase font-bold">
                    Bonus
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Desirable skills and experience that boost candidate reranking score.
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-600">
                {niceToHaveCriteria.length} {niceToHaveCriteria.length === 1 ? "criterion" : "criteria"}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {niceToHaveCriteria.map((criterion, idx) => (
                <Card key={idx} className="border-slate-200 shadow-sm">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-3">
                      <CardTitle className="text-base font-bold text-slate-900">
                        {criterion.title || criterion.criterion_id}
                      </CardTitle>
                      <Badge variant="outline" className="border-slate-300 text-slate-700 font-mono text-xs">
                        Weight: {Math.round(criterion.weight * 100)}%
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <p className="text-slate-600 leading-relaxed">{criterion.description}</p>
                    {criterion.keywords && criterion.keywords.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {criterion.keywords.map((kw: string, kidx: number) => (
                          <span
                            key={kidx}
                            className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[11px]"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          {/* Regenerate Rubric Button */}
          <div className="pt-4 border-t border-slate-200 flex justify-between items-center text-xs text-slate-500">
            <span>
              Rubric version {rubric.version || "1.0"} • Last updated: {rubric.updated_at ? new Date(rubric.updated_at).toLocaleDateString() : "Recent"}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={generateMutation.isPending}
              onClick={() => {
                if (window.confirm("Regenerate this rubric? Any custom adjustments will be overwritten.")) {
                  generateMutation.mutate();
                }
              }}
              className="text-xs text-slate-600 hover:text-slate-900"
            >
              <Sparkles className="h-3.5 w-3.5 mr-1 text-indigo-600" />
              Regenerate Rubric
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
