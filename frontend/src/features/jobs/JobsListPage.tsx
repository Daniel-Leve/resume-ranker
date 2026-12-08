import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, Link } from "react-router-dom";
import { Plus, Search, Archive, ArrowRight, Briefcase, CheckCircle2, AlertCircle, RefreshCw } from "lucide-react";
import { recruiterApi } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Badge } from "../../components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../components/ui/table";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { EmptyState } from "../../components/shared/EmptyState";
import { formatDate } from "../../lib/utils";
import { useToast } from "../../components/ui/toast";

export const JobsListPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState("");

  const {
    data: jobs = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["recruiter-jobs"],
    queryFn: () => recruiterApi.getJobs(),
  });

  const archiveMutation = useMutation({
    mutationFn: (jobId: string) => recruiterApi.archiveJob(jobId),
    onSuccess: () => {
      toast({ title: "Job Archived", description: "The job requisition was archived." });
      queryClient.invalidateQueries({ queryKey: ["recruiter-jobs"] });
    },
    onError: (err: any) => {
      toast({
        title: "Archive Failed",
        description: err.message || "Could not archive job.",
        variant: "destructive",
      });
    },
  });

  const filteredJobs = jobs.filter(
    (j) =>
      j.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      j.job_id.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Job Requisitions
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Active and archived roles configured for AI screening.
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
            className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            New Requisition
          </Button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search by job title or ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 h-10"
          />
        </div>
      </div>

      {/* Requisitions Table */}
      {isLoading ? (
        <div className="py-24 flex justify-center">
          <LoadingSpinner size="lg" text="Retrieving requisitions..." />
        </div>
      ) : isError ? (
        <EmptyState
          title="Failed to Load Jobs"
          description="Could not fetch jobs for this tenant."
          actionLabel="Try Again"
          onAction={() => refetch()}
        />
      ) : filteredJobs.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title={searchTerm ? "No matching jobs" : "No requisitions found"}
          description={
            searchTerm
              ? `No jobs found matching "${searchTerm}".`
              : "Post your first requisition to start candidate sourcing."
          }
          actionLabel={searchTerm ? "Clear Search" : "Create Requisition"}
          onAction={() => (searchTerm ? setSearchTerm("") : navigate("/recruiter/jobs/new"))}
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-50/80">
              <TableRow>
                <TableHead className="w-[35%]">Job Requisition</TableHead>
                <TableHead>Target Shortlist</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Rubric Definition</TableHead>
                <TableHead>Created At</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredJobs.map((job) => (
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
                    </span>{typeof job.final_shortlisted_candidates_count === "number" ? " slots" : ""}
                  </TableCell>
                  <TableCell>
                    <Badge variant={job.status === "OPEN" || job.status === "ACTIVE" ? "success" : "secondary"}>
                      {job.status || "Not provided"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {job.rubric_status === "APPROVED" ? (
                      <Badge variant="success">Approved</Badge>
                    ) : job.rubric_status === "DRAFT" ? (
                      <Badge variant="warning">Draft Ready</Badge>
                    ) : (
                      <Badge variant="outline">Unconfigured</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-slate-500">
                    {job.created_at ? formatDate(job.created_at) : "Not provided"}
                  </TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button size="sm" variant="ghost" onClick={() => navigate(`/recruiter/jobs/${job.job_id}`)}>View job</Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => navigate(`/recruiter/jobs/${job.job_id}/rubric`)}
                      className="text-xs text-slate-600 hover:text-slate-900"
                    >
                      Rubric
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
  );
};
