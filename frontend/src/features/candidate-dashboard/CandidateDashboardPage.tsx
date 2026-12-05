import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Briefcase, Clock, CheckCircle2, AlertCircle, ArrowRight, ExternalLink, RefreshCw, FileText } from "lucide-react";
import { candidateApi } from "../../lib/api";
import { useAuth } from "../auth/AuthContext";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../components/ui/table";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { EmptyState } from "../../components/shared/EmptyState";
import { formatDate } from "../../lib/utils";

export const CandidateDashboardPage: React.FC = () => {
  const { candidateUser } = useAuth();
  const navigate = useNavigate();

  const {
    data: applications = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["candidate-applications", candidateUser?.sub],
    queryFn: () => candidateApi.getMyApplications(),
    refetchInterval: 15 * 1000, // Poll every 15s to capture async status updates
  });

  const getDecisionBadge = (decision?: string, status?: string) => {
    if (decision === "SHORTLISTED") {
      return <Badge variant="success">Shortlisted 🎉</Badge>;
    }
    if (decision === "REJECTED") {
      return <Badge variant="secondary">Not Selected</Badge>;
    }
    if (decision === "NEEDS_REVIEW") {
      return <Badge variant="warning">In Review</Badge>;
    }
    if (status === "PROCESSING" || status === "UPLOADED" || status === "EXTRACTED") {
      return (
        <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 animate-pulse">
          Processing...
        </Badge>
      );
    }
    return <Badge variant="outline">Submitted</Badge>;
  };

  const shortlistedCount = applications.filter((a) => a.decision === "SHORTLISTED").length;
  const inReviewCount = applications.filter(
    (a) => a.decision === "NEEDS_REVIEW" || (!a.decision && a.status !== "REJECTED")
  ).length;

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* Welcome Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Welcome back, {candidateUser?.name || "Candidate"}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Track your job applications, automated screening status, and detailed feedback reports.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="text-slate-600"
          >
            <RefreshCw className={`h-4 w-4 mr-1.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => navigate("/jobs")}
            className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
          >
            Browse New Roles
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <Card className="border-slate-200/80 shadow-sm">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-semibold tracking-wider text-slate-500">
              Total Applications
            </CardDescription>
            <CardTitle className="text-3xl font-bold text-slate-900">
              {isError || isLoading ? "—" : applications.length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <Briefcase className="h-3.5 w-3.5 text-indigo-500" />
              Active submissions on the platform
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 shadow-sm">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-semibold tracking-wider text-slate-500">
              Shortlisted
            </CardDescription>
            <CardTitle className="text-3xl font-bold text-emerald-600">
              {isError || isLoading ? "—" : shortlistedCount}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              Progressing to recruiter interview
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 shadow-sm">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-semibold tracking-wider text-slate-500">
              In Review
            </CardDescription>
            <CardTitle className="text-3xl font-bold text-amber-600">
              {isError || isLoading ? "—" : inReviewCount}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-amber-500" />
              Evaluating evidence against rubric
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Applications List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">Your Submissions</h2>
          <span className="text-xs text-slate-400">Updates automatically</span>
        </div>

        {isLoading ? (
          <div className="py-20 flex justify-center">
            <LoadingSpinner size="lg" text="Retrieving your submissions..." />
          </div>
        ) : isError ? (
          <EmptyState
            title="Failed to Load Applications"
            description="Could not load your submissions from the server. Please try refreshing."
            actionLabel="Try Again"
            onAction={() => refetch()}
          />
        ) : applications.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No applications submitted yet"
            description="You haven't applied to any positions yet. Explore our open requisitions to get started."
            actionLabel="Browse Job Marketplace"
            onAction={() => navigate("/jobs")}
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-50/80">
                <TableRow>
                  <TableHead className="w-[30%]">Position / Job ID</TableHead>
                  <TableHead>Submitted On</TableHead>
                  <TableHead>Screening Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {applications.map((app) => (
                  <TableRow key={app.application_id} className="hover:bg-slate-50/50">
                    <TableCell className="font-medium text-slate-900">
                      <div>
                        <div className="font-bold text-slate-900 flex items-center gap-2">
                          {app.job_title || app.job_id}
                        </div>
                        <div className="text-xs font-mono text-slate-400 mt-0.5">
                          ID: {app.application_id.slice(0, 16)}...
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-slate-500">
                      {app.created_at ? formatDate(app.created_at) : "Recent"}
                    </TableCell>
                    <TableCell>
                      {getDecisionBadge(app.decision, app.status)}
                    </TableCell>
                    <TableCell className="text-right space-x-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/track?jobId=${app.job_id}&appId=${app.application_id}`)}
                        className="text-xs text-slate-600 hover:text-slate-900"
                      >
                        Track
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => navigate(`/candidate/feedback/${app.job_id}/${app.application_id}`)}
                        className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-medium text-xs border border-indigo-200"
                      >
                        View Feedback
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
