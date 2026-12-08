import React from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, Link } from "react-router-dom";
import {
  Briefcase,
  Users,
  CheckCircle2,
  Clock,
  Plus,
  ArrowRight,
  TrendingUp,
  FileCheck,
  Building,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { recruiterApi } from "../../lib/api";
import { useAuth } from "../auth/AuthContext";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../components/ui/table";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { EmptyState } from "../../components/shared/EmptyState";
import { formatDate } from "../../lib/utils";

export const RecruiterDashboardPage: React.FC = () => {
  const { recruiterUser } = useAuth();
  const navigate = useNavigate();

  const {
    data: jobsResponse,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["recruiter-jobs"],
    queryFn: () => recruiterApi.getJobs(),
  });

  const jobs = jobsResponse ?? [];
  const activeJobs = jobs.filter((j) => j.status === "OPEN" || j.status === "ACTIVE");
  const rubricApprovedJobs = jobs.filter((j) => j.rubric_status === "APPROVED");

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Recruiter Workspace Overview
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage your company's requisitions, rubric definitions, and automated candidate evaluations.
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
            onClick={() => navigate("/recruiter/jobs/new")}
            className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium shadow-sm"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Create Requisition
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="border-slate-200/80 shadow-sm">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-semibold tracking-wider text-slate-500">
              Active Requisitions
            </CardDescription>
            <CardTitle className="text-3xl font-bold text-slate-900">
              {isError ? "—" : activeJobs.length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <Briefcase className="h-3.5 w-3.5 text-indigo-500" />
              {isError ? "Unavailable while loading fails" : `${jobs.length} total posted positions`}
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 shadow-sm">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-semibold tracking-wider text-slate-500">
              Approved AI Rubrics
            </CardDescription>
            <CardTitle className="text-3xl font-bold text-emerald-600">
              {isError ? "—" : rubricApprovedJobs.length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <FileCheck className="h-3.5 w-3.5 text-emerald-500" />
              {isError ? "Unavailable while loading fails" : "Roles with an approved rubric"}
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 shadow-sm">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-semibold tracking-wider text-slate-500">
              Jobs awaiting rubric
            </CardDescription>
            <CardTitle className="text-3xl font-bold text-indigo-600">
              {isError ? "—" : jobs.filter((job) => job.rubric_status !== "APPROVED").length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-indigo-500" />
              Based on the current jobs response
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 shadow-sm">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-semibold tracking-wider text-slate-500">
              Data availability
            </CardDescription>
            <CardTitle className="text-3xl font-bold text-slate-900 flex items-center gap-2">
              {isError ? "Unable to load" : isLoading ? "Loading" : "Current"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              This workspace does not infer service health
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Requisitions List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">Your Job Requisitions</h2>
          <Link
            to="/recruiter/jobs"
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
          >
            View all jobs
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {isLoading ? (
          <div className="py-20 flex justify-center">
            <LoadingSpinner size="lg" text="Loading requisitions..." />
          </div>
        ) : isError ? (
          <EmptyState
            title="Could not load requisitions"
            description="Failed to communicate with tenant API endpoint."
            actionLabel="Retry"
            onAction={() => refetch()}
          />
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No job requisitions created yet"
            description="Create your first job requisition to start receiving applicants and generating AI evaluation rubrics."
            actionLabel="Create First Requisition"
            onAction={() => navigate("/recruiter/jobs/new")}
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-50/80">
                <TableRow>
                  <TableHead className="w-[35%]">Job Title / ID</TableHead>
                  <TableHead>Target Shortlist</TableHead>
                  <TableHead>Rubric Status</TableHead>
                  <TableHead>Posted Date</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobs.slice(0, 5).map((job) => (
                  <TableRow key={job.job_id} className="hover:bg-slate-50/50">
                    <TableCell className="font-medium text-slate-900">
                      <div>
                        <div className="font-bold text-slate-900">{job.title}</div>
                        <div className="text-xs font-mono text-slate-400 mt-0.5">
                          ID: {job.job_id}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-slate-600">
                      <span className="font-semibold text-slate-900">
                      {job.final_shortlisted_candidates_count ?? "Not provided"}
                    </span>{typeof job.final_shortlisted_candidates_count === "number" ? " candidates" : ""}
                    </TableCell>
                    <TableCell>
                      {job.rubric_status === "APPROVED" ? (
                        <Badge variant="success">Approved</Badge>
                      ) : job.rubric_status === "DRAFT" ? (
                        <Badge variant="warning">Draft Ready</Badge>
                      ) : (
                        <Badge variant="outline">Not Generated</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-slate-500">
                      {job.created_at ? formatDate(job.created_at) : "Not provided"}
                    </TableCell>
                    <TableCell className="text-right space-x-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/recruiter/jobs/${job.job_id}/rubric`)}
                        className="text-xs text-slate-600 hover:text-slate-900"
                      >
                        Rubric Studio
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => navigate(`/recruiter/jobs/${job.job_id}/candidates`)}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs shadow-sm"
                      >
                        Pipeline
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
