import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  BriefcaseBusiness,
  CheckCheck,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  FileCheck2,
  Plus,
  RefreshCw,
  Users,
} from "lucide-react";
import { recruiterApi } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../components/ui/table";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { EmptyState } from "../../components/shared/EmptyState";
import { formatDate } from "../../lib/utils";
import { presentStatus } from "../../lib/status";
import {
  getApplicationDistribution,
  getJobsAwaitingRubric,
  getOpenJobs,
  getTenantApplicationTotal,
  isCompleteApplicationPage,
} from "./dashboardData";

const statusBadge = (status?: string) => {
  const presentation = presentStatus(status);
  const variant = presentation.tone === "success"
    ? "success"
    : presentation.tone === "warning"
      ? "warning"
      : presentation.tone === "danger"
        ? "danger"
        : "outline";
  return <Badge variant={variant}>{presentation.label}</Badge>;
};

interface MetricCardProps {
  label: string;
  value: number | string;
  description: string;
  icon: React.ElementType;
  tone: "indigo" | "blue" | "green" | "amber";
}

const metricTones: Record<MetricCardProps["tone"], { icon: string; dot: string }> = {
  indigo: { icon: "bg-indigo-50 text-indigo-600", dot: "bg-indigo-500" },
  blue: { icon: "bg-blue-50 text-blue-600", dot: "bg-blue-500" },
  green: { icon: "bg-emerald-50 text-emerald-600", dot: "bg-emerald-500" },
  amber: { icon: "bg-amber-50 text-amber-600", dot: "bg-amber-500" },
};

const MetricCard: React.FC<MetricCardProps> = ({ label, value, description, icon: Icon, tone }) => {
  const colors = metricTones[tone];
  return <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
    <div className="flex items-start justify-between gap-3">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <span className={`grid h-9 w-9 place-items-center rounded-lg ${colors.icon}`}><Icon className="h-4 w-4" aria-hidden="true" /></span>
    </div>
    <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">{value}</p>
    <p className="mt-2 flex items-center gap-2 text-xs text-slate-500"><span className={`h-2 w-2 rounded-full ${colors.dot}`} aria-hidden="true" />{description}</p>
  </section>;
};

export const RecruiterDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [selectedJobId, setSelectedJobId] = useState<string>("");
  const jobsQuery = useQuery({
    queryKey: ["recruiter-jobs"],
    queryFn: () => recruiterApi.getJobs(),
  });
  const jobs = jobsQuery.data ?? [];

  useEffect(() => {
    if (!selectedJobId || !jobs.some((job) => job.job_id === selectedJobId)) {
      setSelectedJobId(jobs[0]?.job_id ?? "");
    }
  }, [jobs, selectedJobId]);

  const selectedJob = jobs.find((job) => job.job_id === selectedJobId);
  const applicationsQuery = useQuery({
    queryKey: ["dashboard-applications", selectedJobId, { limit: 100, skip: 0 }],
    queryFn: () => recruiterApi.getApplications(selectedJobId, { limit: 100, skip: 0 }),
    enabled: Boolean(selectedJobId),
  });
  const applications = applicationsQuery.data?.applications ?? [];
  const applicationTotal = applicationsQuery.data?.total;
  const distribution = useMemo(() => getApplicationDistribution(applications), [applications]);
  const activeJobs = getOpenJobs(jobs);
  const tenantApplicationTotal = getTenantApplicationTotal(jobs);
  const jobsAwaitingRubric = getJobsAwaitingRubric(jobs);
  const completeApplicationScope = isCompleteApplicationPage(applicationTotal, applications.length);
  const selectedShortlisted = completeApplicationScope ? distribution.shortlisted : undefined;
  // The applications endpoint carries final decisions and review status together.
  // Using it for both the card and chart excludes already-confirmed decisions
  // from unresolved review work and avoids a stale queue-count mismatch.
  const selectedReviewCount = completeApplicationScope ? distribution.needsReview : undefined;

  const distributionRows = [
    { label: "Assessment pending", value: distribution.assessmentPending, color: "bg-slate-400" },
    { label: "Awaiting decision", value: distribution.awaitingDecision, color: "bg-indigo-500" },
    { label: "Shortlisted", value: distribution.shortlisted, color: "bg-emerald-500" },
    { label: "Rejected", value: distribution.rejected, color: "bg-slate-600" },
    { label: "Needs review", value: distribution.needsReview, color: "bg-amber-500" },
  ];
  const distributionMax = Math.max(...distributionRows.map((row) => row.value), 1);
  const attentionItems = [
    selectedReviewCount && selectedJob ? {
      title: `${selectedReviewCount} unresolved review ${selectedReviewCount === 1 ? "case" : "cases"}`,
      description: `${selectedJob.title} requires recruiter attention.`,
      color: "bg-amber-500",
      href: `/recruiter/jobs/${selectedJob.job_id}/review-queue`,
    } : null,
    jobsAwaitingRubric[0] ? {
      title: `${jobsAwaitingRubric.length} ${jobsAwaitingRubric.length === 1 ? "job awaits" : "jobs await"} rubric approval`,
      description: "Approve a rubric before using it for evaluation.",
      color: "bg-indigo-500",
      href: `/recruiter/jobs/${jobsAwaitingRubric[0].job_id}/rubric`,
    } : null,
    completeApplicationScope && distribution.awaitingDecision > 0 && selectedJob ? {
      title: `${distribution.awaitingDecision} ${distribution.awaitingDecision === 1 ? "application is" : "applications are"} awaiting a decision`,
      description: `${selectedJob.title} has completed assessments without a final decision.`,
      color: "bg-emerald-500",
      href: `/recruiter/jobs/${selectedJob.job_id}/candidates`,
    } : null,
  ].filter(Boolean) as Array<{ title: string; description: string; color: string; href: string }>;

  const handleRefresh = () => {
    void jobsQuery.refetch();
    if (selectedJobId) {
      void applicationsQuery.refetch();
    }
  };

  if (jobsQuery.isLoading) {
    return <div className="flex min-h-[60vh] items-center justify-center"><LoadingSpinner size="lg" text="Loading your hiring overview…" /></div>;
  }

  if (jobsQuery.isError) {
    return <EmptyState title="Unable to load your hiring overview" description="We could not retrieve jobs for the selected organization." actionLabel="Retry" onAction={() => jobsQuery.refetch()} />;
  }

  return <div className="workspace-page space-y-6 lg:space-y-7">
    <header className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-sm font-medium text-slate-500">Workspace / Overview</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 sm:text-[32px]">Hiring overview</h1>
        <p className="mt-1 text-sm text-slate-500">Manage your recruitment activity in one place.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={handleRefresh} disabled={jobsQuery.isFetching || applicationsQuery.isFetching}>
          <RefreshCw className={`mr-1.5 h-4 w-4 ${jobsQuery.isFetching || applicationsQuery.isFetching ? "animate-spin" : ""}`} />Refresh
        </Button>
        <Button onClick={() => navigate("/recruiter/jobs/new")}><Plus className="mr-1.5 h-4 w-4" />Create job</Button>
      </div>
    </header>

    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Recruitment metrics">
      <MetricCard label="Active jobs" value={activeJobs.length} description="Open positions" icon={BriefcaseBusiness} tone="indigo" />
      <MetricCard label="Total applications" value={tenantApplicationTotal ?? "—"} description={tenantApplicationTotal === undefined ? "Unavailable from job records" : "Across this organization"} icon={Users} tone="blue" />
      <MetricCard label="Shortlisted" value={selectedShortlisted ?? "—"} description={selectedShortlisted === undefined ? "Complete selected-job count unavailable" : "Confirmed decisions for selected job"} icon={CheckCheck} tone="green" />
      <MetricCard label="Needs review" value={selectedReviewCount ?? "—"} description={selectedReviewCount === undefined ? "Select a job to load unresolved cases" : "Unresolved cases for selected job"} icon={CircleAlert} tone="amber" />
    </section>

    {jobs.length === 0 ? (
      <EmptyState icon={BriefcaseBusiness} title="No job openings yet" description="Create a job to begin accepting applications and organize your hiring workflow." actionLabel="Create job" onAction={() => navigate("/recruiter/jobs/new")} />
    ) : <>
      <section className="grid gap-5 xl:grid-cols-[1.35fr_0.85fr]">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-2"><BarChart3 className="h-4 w-4 text-indigo-600" aria-hidden="true" /><h2 className="text-base font-semibold text-slate-900">Application overview</h2></div>
              <p className="mt-1 text-xs text-slate-500">Application status distribution for one job.</p>
            </div>
            <label className="text-xs font-medium text-slate-600">Job
              <select aria-label="Job for application overview" value={selectedJobId} onChange={(event) => setSelectedJobId(event.target.value)} className="mt-1 block h-9 max-w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100">
                {jobs.map((job) => <option key={job.job_id} value={job.job_id}>{job.title}</option>)}
              </select>
            </label>
          </div>
          {applicationsQuery.isLoading ? <div className="flex h-56 items-center justify-center"><LoadingSpinner text="Loading application status…" /></div>
            : applicationsQuery.isError ? <div className="mt-7 rounded-lg border border-rose-100 bg-rose-50 p-4 text-sm text-rose-800"><p>Unable to retrieve this job’s application status.</p><Button size="sm" variant="outline" className="mt-3 border-rose-200 bg-white" onClick={() => applicationsQuery.refetch()}>Try again</Button></div>
              : <>
                <div className="mt-7 space-y-4">
                  {distributionRows.map((row) => <div key={row.label} className="grid grid-cols-[116px_minmax(0,1fr)_28px] items-center gap-3 text-xs sm:grid-cols-[132px_minmax(0,1fr)_32px]">
                    <span className="text-slate-600">{row.label}</span>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full transition-[width] duration-300 ${row.color}`} style={{ width: `${(row.value / distributionMax) * 100}%` }} /></div>
                    <span className="text-right font-medium tabular-nums text-slate-700">{row.value}</span>
                  </div>)}
                </div>
                <p className="mt-6 border-t border-slate-100 pt-4 text-xs text-slate-500">{completeApplicationScope ? `${applicationTotal ?? 0} applications in this job.` : `Showing ${applications.length} of ${applicationTotal ?? "available"} applications; this breakdown is not a job total.`}</p>
              </>}
        </div>

        <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
          <div className="flex items-center gap-2"><ClipboardList className="h-4 w-4 text-slate-700" aria-hidden="true" /><h2 className="text-base font-semibold text-slate-900">Needs your attention</h2></div>
          <p className="mt-1 text-xs text-slate-500">Actions surfaced from current hiring data.</p>
          <div className="mt-5 divide-y divide-slate-100">
            {attentionItems.length ? attentionItems.map((item) => <Link key={item.title} to={item.href} className="group flex gap-3 py-4 first:pt-0 last:pb-0">
              <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${item.color}`} aria-hidden="true" />
              <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-slate-800 group-hover:text-indigo-700">{item.title}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{item.description}</span></span>
              <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400 group-hover:text-indigo-600" aria-hidden="true" />
            </Link>) : <div className="py-7 text-center"><FileCheck2 className="mx-auto h-8 w-8 text-emerald-500" aria-hidden="true" /><p className="mt-3 text-sm font-medium text-slate-800">No actions surfaced</p><p className="mt-1 text-xs leading-5 text-slate-500">There are no unresolved review cases or open jobs awaiting rubric approval.</p></div>}
          </div>
        </aside>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-5 sm:px-6">
          <div><h2 className="text-base font-semibold text-slate-900">Active job openings</h2><p className="mt-1 text-xs text-slate-500">Open positions in this organization.</p></div>
          <Link to="/recruiter/jobs" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-700">View all jobs <ArrowRight className="h-4 w-4" /></Link>
        </div>
        {activeJobs.length === 0 ? <div className="px-6 py-10 text-center text-sm text-slate-500">No open positions are available right now.</div> : <div className="overflow-x-auto"><Table>
          <TableHeader className="bg-slate-50/70"><TableRow><TableHead>Job title</TableHead><TableHead>Applications</TableHead><TableHead>Rubric</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader>
          <TableBody>{activeJobs.slice(0, 5).map((job) => <TableRow key={job.job_id} className="hover:bg-slate-50/60">
            <TableCell><div className="font-medium text-slate-900">{job.title}</div><div className="mt-1 text-xs text-slate-500">{job.created_at ? `Created ${formatDate(job.created_at)}` : "Creation date not provided"}</div></TableCell>
            <TableCell className="text-sm text-slate-700">{typeof job.application_count === "number" ? job.application_count : "Not provided"}</TableCell>
            <TableCell>{statusBadge(job.rubric_status ?? "NOT_CONFIGURED")}</TableCell>
            <TableCell>{statusBadge(job.status)}</TableCell>
            <TableCell className="text-right"><Button variant="ghost" size="sm" onClick={() => navigate(`/recruiter/jobs/${job.job_id}`)}>Manage <ArrowRight className="ml-1 h-3.5 w-3.5" /></Button></TableCell>
          </TableRow>)}</TableBody>
        </Table></div>}
      </section>
    </>}
  </div>;
};
