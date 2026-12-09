import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import {
  Archive,
  ArrowRight,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FileCheck2,
  MoreVertical,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { getRecruiterTenantId, recruiterApi } from "../../lib/api";
import type { Job } from "../../types";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Badge } from "../../components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { Textarea } from "../../components/ui/textarea";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { EmptyState } from "../../components/shared/EmptyState";
import { useToast } from "../../components/ui/toast";
import { formatDate } from "../../lib/utils";
import { presentStatus } from "../../lib/status";
import { filterAndSortJobs, getJobMetrics, type JobFilter, type JobSort, isOpenJob } from "./jobsData";

const statusVariant = (status?: string) => {
  const tone = presentStatus(status).tone;
  if (tone === "success") return "success" as const;
  if (tone === "warning") return "warning" as const;
  if (tone === "danger") return "danger" as const;
  return "outline" as const;
};

const MetricCard: React.FC<{ label: string; value: number | string; description: string }> = ({ label, value, description }) => (
  <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
    <p className="text-sm font-medium text-slate-500">{label}</p>
    <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{value}</p>
    <p className="mt-2 text-xs text-slate-500">{description}</p>
  </section>
);

export const JobsListPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState("");
  const [filter, setFilter] = useState<JobFilter>("ALL");
  const [sort, setSort] = useState<JobSort>("NEWEST");
  const [openMenuJobId, setOpenMenuJobId] = useState<string | null>(null);
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");

  const jobsQuery = useQuery({ queryKey: ["recruiter-jobs"], queryFn: () => recruiterApi.getJobs() });
  const profileQuery = useQuery({ queryKey: ["recruiter-profile"], queryFn: recruiterApi.getProfile, retry: false });
  const tenantQuery = useQuery({ queryKey: ["current-recruiter-tenant"], queryFn: getRecruiterTenantId, retry: false });
  const jobs = jobsQuery.data ?? [];
  const isAdmin = profileQuery.data?.tenants.some((tenant) => tenant.tenant_id === tenantQuery.data && tenant.role === "ADMIN") ?? false;
  const metrics = getJobMetrics(jobs);
  const visibleJobs = useMemo(() => filterAndSortJobs(jobs, searchTerm, filter, sort), [filter, jobs, searchTerm, sort]);

  const refreshJobs = () => queryClient.invalidateQueries({ queryKey: ["recruiter-jobs"] });
  const updateMutation = useMutation({
    mutationFn: ({ jobId, payload }: { jobId: string; payload: Partial<{ title: string; description: string; status: string }> }) => recruiterApi.updateJob(jobId, payload),
    onSuccess: (_, variables) => {
      toast({ title: "Job updated", description: variables.payload.status ? `The job is now ${variables.payload.status.toLowerCase()}.` : "Your job changes have been saved.", variant: "success" });
      setOpenMenuJobId(null);
      setEditingJob(null);
      refreshJobs();
    },
    onError: (error: Error) => toast({ title: "Unable to update job", description: error.message || "Please try again.", variant: "destructive" }),
  });
  const archiveMutation = useMutation({
    mutationFn: (jobId: string) => recruiterApi.archiveJob(jobId),
    onSuccess: () => {
      toast({ title: "Job archived", description: "The job and its application history remain available in the archive.", variant: "success" });
      setOpenMenuJobId(null);
      refreshJobs();
    },
    onError: (error: Error) => toast({ title: "Unable to archive job", description: error.message || "Please try again.", variant: "destructive" }),
  });

  const openEditDialog = (job: Job) => {
    setOpenMenuJobId(null);
    setEditingJob(job);
    setEditTitle(job.title);
    setEditDescription(job.description);
  };
  const copyApplicationLink = async (job: Job) => {
    if (!navigator.clipboard) {
      toast({ title: "Copy unavailable", description: "Your browser does not support copying this application link.", variant: "destructive" });
      return;
    }
    await navigator.clipboard.writeText(`${window.location.origin}/jobs/${job.job_id}/apply`);
    toast({ title: "Application link copied", description: "Share this link with candidates to start an application.", variant: "success" });
    setOpenMenuJobId(null);
  };
  const changeLifecycle = (job: Job, status: "OPEN" | "CLOSED") => {
    const action = status === "OPEN" ? "reopen applications for" : "close applications for";
    if (window.confirm(`Are you sure you want to ${action} ${job.title}?`)) {
      updateMutation.mutate({ jobId: job.job_id, payload: { status } });
    }
  };
  const archiveJob = (job: Job) => {
    if (window.confirm(`Archive ${job.title}? Its application history will be preserved.`)) {
      archiveMutation.mutate(job.job_id);
    }
  };

  const tabs: Array<{ id: JobFilter; label: string; count: number }> = [
    { id: "ALL", label: "All jobs", count: metrics.total },
    { id: "OPEN", label: "Open", count: metrics.open },
    { id: "CLOSED", label: "Closed", count: metrics.closed },
    { id: "ARCHIVED", label: "Archived", count: jobs.filter((job) => job.status === "ARCHIVED").length },
  ];

  if (jobsQuery.isLoading) return <div className="flex min-h-[60vh] items-center justify-center"><LoadingSpinner size="lg" text="Loading job openings…" /></div>;
  if (jobsQuery.isError) return <EmptyState title="Unable to load job openings" description="We could not retrieve jobs for the selected organization." actionLabel="Retry" onAction={() => jobsQuery.refetch()} />;

  return <div className="workspace-page space-y-6 lg:space-y-7">
    <header className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-[32px]">Job openings</h1>
        <p className="mt-1 text-sm text-slate-500">Create, manage and monitor your recruitment openings.</p>
      </div>
      <Button onClick={() => navigate("/recruiter/jobs/new")} disabled={!isAdmin || profileQuery.isLoading || tenantQuery.isLoading} title={!isAdmin ? "Only organization administrators can create jobs." : undefined}><Plus className="mr-1.5 h-4 w-4" />Create job</Button>
    </header>

    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Job opening metrics">
      <MetricCard label="Total jobs" value={metrics.total} description="Includes archived jobs" />
      <MetricCard label="Open positions" value={metrics.open} description="Accepting applications" />
      <MetricCard label="Closed jobs" value={metrics.closed} description="Not accepting applications" />
      <MetricCard label="Applications" value={metrics.applicationTotal ?? "—"} description={metrics.applicationTotal === undefined ? "Unavailable from job records" : "Across all job records"} />
    </section>

    <section className="rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex flex-wrap gap-1 border-b border-slate-100 p-2" role="tablist" aria-label="Job status filter">
        {tabs.map((tab) => <button key={tab.id} role="tab" aria-selected={filter === tab.id} onClick={() => setFilter(tab.id)} className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${filter === tab.id ? "bg-indigo-50 text-indigo-700" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>{tab.label} <span className="tabular-nums">({tab.count})</span></button>)}
      </div>
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" /><Input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} className="h-10 pl-9" placeholder="Search job titles…" aria-label="Search job titles" /></div>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="job-sort">Sort job openings</label>
          <div className="relative"><select id="job-sort" value={sort} onChange={(event) => setSort(event.target.value as JobSort)} className="h-10 appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-8 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"><option value="NEWEST">Newest first</option><option value="OLDEST">Oldest first</option><option value="TITLE_ASC">Job title A–Z</option><option value="TITLE_DESC">Job title Z–A</option></select><ChevronDown className="pointer-events-none absolute right-2.5 top-3 h-4 w-4 text-slate-400" aria-hidden="true" /></div>
          <Button variant="outline" size="sm" onClick={() => jobsQuery.refetch()} disabled={jobsQuery.isFetching}><RefreshCw className={`mr-1.5 h-4 w-4 ${jobsQuery.isFetching ? "animate-spin" : ""}`} />Refresh</Button>
        </div>
      </div>
    </section>

    {jobs.length === 0 ? <EmptyState icon={BriefcaseBusiness} title="No job openings yet" description="Create a job to begin accepting candidate applications." actionLabel={isAdmin ? "Create job" : undefined} onAction={isAdmin ? () => navigate("/recruiter/jobs/new") : undefined} />
      : visibleJobs.length === 0 ? <EmptyState icon={Search} title="No matching job openings" description="Try another title or clear the current status filter." actionLabel="Clear filters" onAction={() => { setSearchTerm(""); setFilter("ALL"); }} />
        : <section className="space-y-3" aria-label="Job opening results">
          {visibleJobs.map((job) => <article key={job.job_id} className="relative grid gap-5 rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-[0_8px_20px_rgba(15,23,42,0.06)] sm:grid-cols-[minmax(0,1.45fr)_minmax(250px,0.8fr)_auto] sm:items-center sm:p-5">
            <div className="flex min-w-0 items-start gap-3.5"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><BriefcaseBusiness className="h-5 w-5" aria-hidden="true" /></span><div className="min-w-0"><h2 className="truncate text-base font-semibold text-slate-900">{job.title}</h2><p className="mt-1 text-xs text-slate-500">{job.created_at ? `Created ${formatDate(job.created_at)}` : "Creation date not provided"}</p><div className="mt-2">{statusVariant(job.status) ? <Badge variant={statusVariant(job.status)}>{presentStatus(job.status).label}</Badge> : null}</div></div></div>
            <dl className="grid grid-cols-2 gap-4 border-y border-slate-100 py-4 sm:border-y-0 sm:border-l sm:py-0 sm:pl-6"><div><dt className="text-xs text-slate-500">Applicants</dt><dd className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{typeof job.application_count === "number" ? job.application_count : "—"}</dd></div><div><dt className="text-xs text-slate-500">Rubric</dt><dd className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-700">{job.rubric_status === "APPROVED" && <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />}<span className={job.rubric_status === "APPROVED" ? "text-emerald-700" : ""}>{presentStatus(job.rubric_status ?? "NOT_CONFIGURED").label}</span></dd></div>{typeof job.final_shortlisted_candidates_count === "number" && <div className="col-span-2 text-xs text-slate-500">Target shortlist: <span className="font-medium text-slate-700">{job.final_shortlisted_candidates_count}</span></div>}</dl>
            <div className="flex items-center justify-end gap-2"><Button size="sm" onClick={() => navigate(`/recruiter/jobs/${job.job_id}`)}>Manage job <ArrowRight className="ml-1 h-3.5 w-3.5" /></Button><div className="relative"><Button variant="ghost" size="icon" onClick={() => setOpenMenuJobId((current) => current === job.job_id ? null : job.job_id)} aria-label={`More actions for ${job.title}`} aria-haspopup="menu" aria-expanded={openMenuJobId === job.job_id}><MoreVertical className="h-4 w-4" /></Button>
              {openMenuJobId === job.job_id && <div role="menu" className="absolute right-0 z-20 mt-2 w-52 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg">{isOpenJob(job) && <><Link role="menuitem" to={`/jobs/${job.job_id}`} target="_blank" onClick={() => setOpenMenuJobId(null)} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"><ExternalLink className="h-4 w-4" />View public posting</Link><button role="menuitem" onClick={() => void copyApplicationLink(job)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"><Copy className="h-4 w-4" />Copy application link</button></>}{isAdmin && <><div className="my-1 border-t border-slate-100" /><button role="menuitem" onClick={() => openEditDialog(job)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50">Edit job</button>{isOpenJob(job) ? <button role="menuitem" onClick={() => changeLifecycle(job, "CLOSED")} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"><X className="h-4 w-4" />Close applications</button> : job.status === "CLOSED" ? <button role="menuitem" onClick={() => changeLifecycle(job, "OPEN")} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"><Check className="h-4 w-4" />Reopen applications</button> : null}{job.status !== "ARCHIVED" && <button role="menuitem" onClick={() => archiveJob(job)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-rose-700 hover:bg-rose-50"><Archive className="h-4 w-4" />Archive job</button>}</>}</div>}</div></div>
          </article>)}
          <p className="pt-1 text-xs text-slate-500">Showing {visibleJobs.length} {visibleJobs.length === 1 ? "job opening" : "job openings"}{filter !== "ALL" || searchTerm ? " from the current filters" : ""}.</p>
        </section>}

    <Dialog open={Boolean(editingJob)} onOpenChange={(open) => { if (!open) setEditingJob(null); }}>
      <DialogContent><DialogHeader><DialogTitle>Edit job</DialogTitle><DialogDescription>Update the title or description for this job opening. Existing applications and screening history are preserved.</DialogDescription></DialogHeader><div className="space-y-4"><label className="block text-sm font-medium text-slate-700" htmlFor="edit-job-title">Job title<Input id="edit-job-title" value={editTitle} onChange={(event) => setEditTitle(event.target.value)} className="mt-1.5" /></label><label className="block text-sm font-medium text-slate-700" htmlFor="edit-job-description">Description<Textarea id="edit-job-description" value={editDescription} onChange={(event) => setEditDescription(event.target.value)} className="mt-1.5 min-h-36" /></label></div><DialogFooter><Button variant="outline" onClick={() => setEditingJob(null)}>Cancel</Button><Button disabled={!editTitle.trim() || updateMutation.isPending} onClick={() => editingJob && updateMutation.mutate({ jobId: editingJob.job_id, payload: { title: editTitle.trim(), description: editDescription.trim() } })}>{updateMutation.isPending ? "Saving…" : "Save changes"}</Button></DialogFooter></DialogContent>
    </Dialog>
  </div>;
};
