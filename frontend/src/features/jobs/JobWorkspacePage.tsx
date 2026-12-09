import React, { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Link, NavLink, Outlet, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, Clipboard, ExternalLink, FileText, Pencil, RefreshCw, Sparkles, Users } from "lucide-react";
import { getRecruiterTenantId, recruiterApi } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/EmptyState";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/utils";
import { presentStatus } from "@/lib/status";
import type { ScreeningRun } from "@/types";
import { isOpenJob } from "./jobsData";
import { getAssessedApplicationCount, getIndexingSummary, getRecommendationDistribution } from "./jobWorkspaceData";

const tabs = ["Overview", "Applications", "Rubric", "Screening", "Review queue"] as const;
const paths: Record<(typeof tabs)[number], string> = { Overview: ".", Applications: "applications", Rubric: "rubric", Screening: "candidates", "Review queue": "review-queue" };

const toneToBadge = (value?: string) => {
  const tone = presentStatus(value).tone;
  return tone === "success" ? "success" as const : tone === "warning" ? "warning" as const : tone === "danger" ? "danger" as const : "outline" as const;
};

const SummaryMetric: React.FC<{ label: string; value: number | string; detail: string; tone: "indigo" | "blue" | "green" | "amber" }> = ({ label, value, detail, tone }) => {
  const dot = { indigo: "bg-indigo-500", blue: "bg-blue-500", green: "bg-emerald-500", amber: "bg-amber-500" }[tone];
  return <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><div className="flex items-center justify-between"><p className="text-sm font-medium text-slate-500">{label}</p><span className={`h-2.5 w-2.5 rounded-full ${dot}`} aria-hidden="true" /></div><p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">{value}</p><p className="mt-2 text-xs text-slate-500">{detail}</p></section>;
};

const LifecycleRow: React.FC<{ label: string; status?: string; detail: string }> = ({ label, status = "NOT_STARTED", detail }) => {
  const presentation = presentStatus(status);
  const symbol = presentation.tone === "success" ? "✓" : presentation.tone === "danger" ? "!" : presentation.tone === "warning" ? "•" : "–";
  const color = presentation.tone === "success" ? "bg-emerald-100 text-emerald-700" : presentation.tone === "danger" ? "bg-rose-100 text-rose-700" : presentation.tone === "warning" ? "bg-amber-100 text-amber-700" : presentation.tone === "info" ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-600";
  return <div className="flex items-center gap-3 py-2.5"><span className={`grid h-5 w-5 place-items-center rounded-full text-xs font-bold ${color}`} aria-hidden="true">{symbol}</span><span className="min-w-0 flex-1"><span className="block text-sm text-slate-700">{label}</span><span className="block text-xs text-slate-500">{detail}</span></span><span className="text-xs font-medium text-slate-600">{presentation.label}</span></div>;
};

export const JobWorkspacePage: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const jobQuery = useQuery({ queryKey: ["job-detail", jobId], queryFn: () => recruiterApi.getJob(jobId!), enabled: Boolean(jobId) });
  const profileQuery = useQuery({ queryKey: ["recruiter-profile"], queryFn: recruiterApi.getProfile, retry: false });
  const tenantQuery = useQuery({ queryKey: ["current-recruiter-tenant"], queryFn: getRecruiterTenantId, retry: false });
  const job = jobQuery.data;
  const isAdmin = profileQuery.data?.tenants.some((tenant) => tenant.tenant_id === tenantQuery.data && tenant.role === "ADMIN") ?? false;
  const updateMutation = useMutation({
    mutationFn: () => recruiterApi.updateJob(jobId!, { title: title.trim(), description: description.trim() }),
    onSuccess: () => {
      toast({ title: "Job updated", description: "Your job details have been saved.", variant: "success" });
      setEditing(false);
      queryClient.invalidateQueries({ queryKey: ["job-detail", jobId] });
      queryClient.invalidateQueries({ queryKey: ["recruiter-jobs"] });
    },
    onError: (error: Error) => toast({ title: "Unable to update job", description: error.message || "Please try again.", variant: "destructive" }),
  });
  const beginEdit = () => {
    if (!job) return;
    setTitle(job.title);
    setDescription(job.description);
    setEditing(true);
  };
  const copyApplicationLink = async () => {
    if (!job || !navigator.clipboard) {
      toast({ title: "Copy unavailable", description: "Your browser does not support copying this link.", variant: "destructive" });
      return;
    }
    await navigator.clipboard.writeText(`${window.location.origin}/jobs/${job.job_id}/apply`);
    toast({ title: "Application link copied", description: "Share it with candidates to begin an application.", variant: "success" });
  };

  if (jobQuery.isLoading) return <div className="flex min-h-[60vh] items-center justify-center"><LoadingSpinner size="lg" text="Loading job workspace…" /></div>;
  if (jobQuery.isError || !job) return <EmptyState title="Unable to load this job" description="The job may be unavailable to your organization." actionLabel="Back to job openings" onAction={() => navigate("/recruiter/jobs")} />;

  return <div className="workspace-page space-y-5">
    <section className="rounded-xl border border-slate-200 bg-white px-5 py-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:px-6">
      <Link to="/recruiter/jobs" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-indigo-700"><ArrowLeft className="h-4 w-4" />Back to job openings</Link>
      <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0"><h1 className="truncate text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{job.title}</h1><div className="mt-3 flex flex-wrap items-center gap-2.5"><Badge variant={toneToBadge(job.status)}>{presentStatus(job.status).label}</Badge>{job.created_at && <span className="text-xs text-slate-500">Created {formatDate(job.created_at)}</span>}{typeof job.final_shortlisted_candidates_count === "number" && <span className="text-xs text-slate-500">Target shortlist: {job.final_shortlisted_candidates_count}</span>}</div></div><div className="flex flex-wrap gap-2">{isOpenJob(job) && <><Link to={`/jobs/${job.job_id}`} target="_blank"><Button variant="outline" size="sm"><ExternalLink className="mr-1.5 h-4 w-4" />Public posting</Button></Link><Button variant="outline" size="sm" onClick={() => void copyApplicationLink()}><Clipboard className="mr-1.5 h-4 w-4" />Copy application link</Button></>}{isAdmin && <Button variant="outline" size="sm" onClick={beginEdit}><Pencil className="mr-1.5 h-4 w-4" />Edit job</Button>}</div></div>
      <nav className="mt-6 flex gap-1 overflow-x-auto border-t border-slate-100 pt-4" aria-label="Job workspace sections">{tabs.map((tab) => <NavLink end={tab === "Overview"} key={tab} to={paths[tab]} className={({ isActive }) => `relative whitespace-nowrap px-3 py-2.5 text-sm font-medium ${isActive ? "text-indigo-700 after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-indigo-600" : "text-slate-500 hover:text-slate-800"}`}>{tab}</NavLink>)}</nav>
    </section>
    <Outlet />
    <Dialog open={editing} onOpenChange={(open) => { if (!open) setEditing(false); }}><DialogContent><DialogHeader><DialogTitle>Edit job</DialogTitle><DialogDescription>Update the job title or description. Existing applications and screening history are preserved.</DialogDescription></DialogHeader><div className="space-y-4"><label htmlFor="workspace-edit-title" className="block text-sm font-medium text-slate-700">Job title<Input id="workspace-edit-title" className="mt-1.5" value={title} onChange={(event) => setTitle(event.target.value)} /></label><label htmlFor="workspace-edit-description" className="block text-sm font-medium text-slate-700">Description<Textarea id="workspace-edit-description" className="mt-1.5 min-h-36" value={description} onChange={(event) => setDescription(event.target.value)} /></label></div><DialogFooter><Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button><Button disabled={!title.trim() || updateMutation.isPending} onClick={() => updateMutation.mutate()}>{updateMutation.isPending ? "Saving…" : "Save changes"}</Button></DialogFooter></DialogContent></Dialog>
  </div>;
};

export const JobOverviewPage: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const [showFullDescription, setShowFullDescription] = useState(false);
  const applicationsQuery = useQuery({ queryKey: ["job-applications", jobId, 0, 100], queryFn: () => recruiterApi.getApplications(jobId!, { limit: 100, skip: 0 }), enabled: Boolean(jobId) });
  const resultsQuery = useQuery({ queryKey: ["screening-results", jobId], queryFn: () => recruiterApi.getScreeningResults(jobId!), enabled: Boolean(jobId), retry: false });
  const statusQuery = useQuery({
    queryKey: ["screening-status", jobId], queryFn: () => recruiterApi.getScreeningStatus(jobId!), enabled: Boolean(jobId), retry: false,
    refetchInterval: (query) => {
      const state = query.state.data?.screening_run_status;
      return state === "QUEUED" || state?.startsWith("RUNNING") ? 4000 : false;
    },
  });
  const reviewQuery = useQuery({ queryKey: ["review-queue", jobId], queryFn: () => recruiterApi.getReviewQueue(jobId!), enabled: Boolean(jobId), retry: false });
  const jobQuery = useQuery({ queryKey: ["job-detail", jobId], queryFn: () => recruiterApi.getJob(jobId!), enabled: Boolean(jobId) });
  const job = jobQuery.data;
  const applicationPage = applicationsQuery.data;
  const applications = applicationPage?.applications ?? [];
  const totalApplications = applicationPage?.total;
  const assessed = getAssessedApplicationCount(applications, totalApplications);
  const recommendation = useMemo(() => getRecommendationDistribution(resultsQuery.data?.candidates), [resultsQuery.data?.candidates]);
  const indexing = getIndexingSummary(applications, totalApplications);
  const reviewCount = reviewQuery.data?.length;
  const latestRun: ScreeningRun | undefined = resultsQuery.data;
  const recommendationRows = recommendation ? [
    { label: "Recommended shortlist", count: recommendation.shortlist, color: "bg-emerald-500" },
    { label: "Recommended rejection", count: recommendation.rejection, color: "bg-slate-500" },
    { label: "Needs review", count: recommendation.needsReview, color: "bg-amber-500" },
    { label: "Assessment pending", count: recommendation.pending, color: "bg-indigo-400" },
  ] : [];
  const recommendationTotal = recommendationRows.reduce((total, row) => total + row.count, 0);

  if (jobQuery.isLoading) return <LoadingSpinner size="lg" text="Loading job overview…" className="py-24" />;
  if (jobQuery.isError || !job) return <EmptyState title="Unable to load this job overview" description="The job may be unavailable to your organization." actionLabel="Back to job openings" onAction={() => history.back()} />;

  const isDescriptionLong = job.description.length > 900;
  return <div className="space-y-5">
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Job metrics"><SummaryMetric label="Applications" value={totalApplications ?? "—"} detail={totalApplications === undefined ? "Unable to load" : "Total received"} tone="indigo" /><SummaryMetric label="Assessed" value={assessed ?? "—"} detail={assessed === undefined ? "Complete count unavailable" : "Rubric assessment completed"} tone="blue" /><SummaryMetric label="Recommended shortlist" value={recommendation?.shortlist ?? "—"} detail={recommendation ? "Latest AI recommendation" : "Screening not started"} tone="green" /><SummaryMetric label="Needs review" value={reviewCount ?? "—"} detail={reviewCount === undefined ? "Unable to load" : "Current unresolved cases"} tone="amber" /></section>

    <section className="grid gap-5 xl:grid-cols-[1.35fr_0.85fr]"><div className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6"><div className="flex items-start justify-between gap-4"><div><h2 className="text-base font-semibold text-slate-900">Screening recommendations</h2><p className="mt-1 text-xs text-slate-500">Latest-run AI recommendations. These are not recruiter decisions.</p></div><Link to={`/recruiter/jobs/${jobId}/candidates`} className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-700">Open results <ArrowRight className="h-4 w-4" /></Link></div>{resultsQuery.isLoading ? <div className="flex h-44 items-center justify-center"><LoadingSpinner text="Loading recommendations…" /></div> : resultsQuery.isError || !recommendation ? <div className="flex h-44 flex-col items-center justify-center text-center"><Sparkles className="h-8 w-8 text-slate-300" /><p className="mt-3 text-sm font-medium text-slate-700">Screening has not been performed</p><p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">Start screening from the existing Screening workspace after applications have been processed.</p></div> : <><div className="mt-6 flex h-3 overflow-hidden rounded-full bg-slate-100">{recommendationRows.map((row) => row.count > 0 && <span key={row.label} className={row.color} style={{ width: `${(row.count / Math.max(recommendationTotal, 1)) * 100}%` }} title={`${row.label}: ${row.count}`} />)}</div><div className="mt-5 grid gap-3 sm:grid-cols-2">{recommendationRows.map((row) => <div key={row.label} className="flex items-center justify-between text-sm"><span className="flex items-center gap-2 text-slate-600"><span className={`h-2.5 w-2.5 rounded-full ${row.color}`} />{row.label}</span><span className="font-medium tabular-nums text-slate-800">{row.count}</span></div>)}</div></>}</div>
      <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6"><div className="flex items-center justify-between"><div><h2 className="text-base font-semibold text-slate-900">Screening status</h2><p className="mt-1 text-xs text-slate-500">Lifecycle status for this job.</p></div><Button variant="ghost" size="icon" onClick={() => { void applicationsQuery.refetch(); void resultsQuery.refetch(); void statusQuery.refetch(); void reviewQuery.refetch(); }} aria-label="Refresh screening status"><RefreshCw className="h-4 w-4" /></Button></div><div className="mt-4 divide-y divide-slate-100"><LifecycleRow label="Resume indexing" status={indexing?.status} detail={indexing?.detail ?? "Complete count unavailable"} /><LifecycleRow label="Hybrid retrieval" status={latestRun?.phase2_status ?? statusQuery.data?.screening_run_status ?? "NOT_STARTED"} detail={latestRun ? "Latest screening run" : "No screening run yet"} /><LifecycleRow label="Semantic reranking" status={latestRun?.phase3_status ?? "NOT_STARTED"} detail={latestRun ? "Latest screening run" : "No screening run yet"} /><LifecycleRow label="Rubric assessment" status={latestRun?.phase4_status ?? "NOT_STARTED"} detail={latestRun ? "Independent assessment status" : "No assessment queued"} /></div></aside></section>

    <section className="grid gap-5 xl:grid-cols-[1.35fr_0.85fr]"><div className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6"><div className="flex items-center justify-between gap-4"><div><h2 className="text-base font-semibold text-slate-900">About this role</h2><p className="mt-1 text-xs text-slate-500">Job description supplied by your organization.</p></div>{isDescriptionLong && <Button type="button" variant="ghost" size="sm" onClick={() => setShowFullDescription((show) => !show)}>{showFullDescription ? "Show less" : "Read full description"}</Button>}</div><div className={`prose prose-slate mt-5 max-w-none text-sm leading-7 prose-headings:text-slate-900 prose-p:text-slate-600 prose-li:text-slate-600 ${!showFullDescription && isDescriptionLong ? "max-h-48 overflow-hidden" : ""}`}><ReactMarkdown>{job.description}</ReactMarkdown></div>{!showFullDescription && isDescriptionLong && <div className="pointer-events-none -mt-12 h-12 bg-gradient-to-t from-white to-transparent" />}</div>
      <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6"><h2 className="text-base font-semibold text-slate-900">Quick actions</h2><p className="mt-1 text-xs text-slate-500">Continue the hiring workflow for this role.</p><div className="mt-5 space-y-2"><Link to={`/recruiter/jobs/${jobId}/applications`} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 hover:border-indigo-200 hover:bg-indigo-50/40"><span className="flex items-center gap-2"><Users className="h-4 w-4 text-indigo-600" />View applications</span><ArrowRight className="h-4 w-4 text-indigo-500" /></Link><Link to={`/recruiter/jobs/${jobId}/rubric`} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 hover:border-indigo-200 hover:bg-indigo-50/40"><span className="flex items-center gap-2"><FileText className="h-4 w-4 text-indigo-600" />{job.rubric_status === "APPROVED" ? "View evaluation rubric" : "Prepare evaluation rubric"}</span><ArrowRight className="h-4 w-4 text-indigo-500" /></Link><Link to={`/recruiter/jobs/${jobId}/candidates`} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 hover:border-indigo-200 hover:bg-indigo-50/40"><span className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-indigo-600" />Open screening results</span><ArrowRight className="h-4 w-4 text-indigo-500" /></Link>{typeof reviewCount === "number" && reviewCount > 0 && <Link to={`/recruiter/jobs/${jobId}/review-queue`} className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2.5 text-sm text-amber-900 hover:bg-amber-50"><span>Resolve pending review</span><span className="flex items-center gap-2 font-medium">{reviewCount}<ArrowRight className="h-4 w-4" /></span></Link>}</div></aside></section>
  </div>;
};
