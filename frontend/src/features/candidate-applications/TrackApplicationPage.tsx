import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, ArrowRight, BriefcaseBusiness, Check, CheckCircle2, Circle, Clock3, ExternalLink, RefreshCw } from "lucide-react";
import { candidateApi, type ApiError } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { EmptyState } from "../../components/shared/EmptyState";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { formatDate } from "../../lib/utils";
import { useAuth } from "../auth/AuthContext";
import { candidateApplicationMilestones, latestCandidateUpdate, presentCandidateApplication, shouldPollCandidateApplication, type CandidateMilestoneState, type CandidateStatusTone } from "../candidate-dashboard/candidateDashboardData";

export const TrackApplicationPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { candidateUser } = useAuth();
  const jobId = searchParams.get("jobId") || "";
  const applicationId = searchParams.get("appId") || "";
  const applicationQuery = useQuery({
    queryKey: ["candidate-application-status", candidateUser?.sub, applicationId],
    queryFn: () => candidateApi.getApplicationStatus(jobId, applicationId),
    enabled: Boolean(candidateUser?.sub && jobId && applicationId),
    retry: false,
    refetchInterval: (query) => query.state.data && shouldPollCandidateApplication(query.state.data) ? 30_000 : false,
  });

  if (!jobId || !applicationId) return <div className="py-8"><EmptyState title="Choose an application to track" description="Open one of your candidate-owned applications from My applications to see its latest updates." actionLabel="Go to my applications" onAction={() => navigate("/candidate/dashboard")} /></div>;
  if (applicationQuery.isLoading) return <div className="flex min-h-[55vh] items-center justify-center"><LoadingSpinner size="lg" text="Loading your application…" /></div>;
  if (applicationQuery.isError || !applicationQuery.data) return <TrackingError error={applicationQuery.error as ApiError | null} retry={() => void applicationQuery.refetch()} back={() => navigate("/candidate/dashboard")} />;

  const application = applicationQuery.data;
  const status = presentCandidateApplication(application);
  const update = latestCandidateUpdate(application);
  const organization = application.tenant_name && application.tenant_name !== "Hiring Company" ? application.tenant_name : undefined;
  const milestones = candidateApplicationMilestones(application);

  return <div className="mx-auto max-w-[1040px] space-y-5 pb-5">
    <Link to="/candidate/dashboard" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-indigo-700"><ArrowLeft className="h-4 w-4" />Back to my applications</Link>
    <header><h1 className="text-3xl font-semibold tracking-tight text-slate-900">Track your application</h1><p className="mt-1 text-sm text-slate-500">Follow the latest updates on your recruitment journey.</p></header>

    <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-start gap-3"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><BriefcaseBusiness className="h-6 w-6" /></span><div className="min-w-0"><h2 className="truncate text-lg font-semibold text-slate-900">{application.job_title || "Job application"}</h2>{organization && <p className="mt-0.5 truncate text-sm text-slate-500">{organization}</p>}<p className="mt-1 text-xs text-slate-500">Applied {application.created_at ? formatDate(application.created_at) : "date not provided"}</p></div></div><div className="flex shrink-0 items-center gap-3"><StatusBadge tone={status.tone} label={status.label} /><Button size="sm" variant="ghost" onClick={() => navigate(`/jobs/${application.job_id}`)}>View job details <ExternalLink className="ml-1.5 h-3.5 w-3.5" /></Button></div></section>

    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6"><h2 className="text-base font-semibold text-slate-900">Application progress</h2><p className="mt-1 text-xs text-slate-500">Your confirmed recruitment milestones.</p><div className="mt-6 grid gap-5 sm:grid-cols-4">{milestones.map((milestone) => <Milestone key={milestone.label} milestone={milestone} />)}</div></section>

    <section className="grid gap-5 lg:items-start lg:grid-cols-[minmax(0,1.55fr)_minmax(290px,0.85fr)]"><article className={`self-start rounded-xl border p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${updateTone(update.tone)}`}><div className="flex items-start justify-between gap-4"><div><h2 className="text-base font-semibold">Latest update</h2><div className="mt-4 flex gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/80"><UpdateIcon tone={update.tone} /></span><div><h3 className="text-sm font-semibold">{update.title}</h3><p className="mt-1 text-sm leading-6 opacity-90">{update.description}</p></div></div></div><Button size="sm" variant="outline" disabled={applicationQuery.isFetching} onClick={() => void applicationQuery.refetch()}><RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${applicationQuery.isFetching ? "animate-spin" : ""}`} />Check for updates</Button></div></article>
      <aside className="space-y-4"><section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><h2 className="text-sm font-semibold text-slate-900">Application details</h2><dl className="mt-3 divide-y divide-slate-100 text-sm"><Detail label="Submitted on" value={application.created_at ? formatDate(application.created_at) : "Not provided"} /><Detail label="Resume status" value={milestones[1].state === "complete" ? "Processed" : milestones[1].state === "current" ? "Processing" : milestones[1].state === "unavailable" ? "Not available" : "Pending"} /><Detail label="Current status" value={status.label} />{application.updated_at && <Detail label="Last updated" value={formatDate(application.updated_at)} />}</dl></section><section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><h2 className="text-sm font-semibold text-slate-900">Application feedback</h2>{application.has_feedback ? <><p className="mt-1 text-sm leading-6 text-slate-500">Candidate-facing feedback is available for this application.</p><Button size="sm" className="mt-4 w-full" onClick={() => navigate(`/candidate/feedback/${application.job_id}/${application.application_id}`)}>View feedback <ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Button></> : <p className="mt-2 text-sm leading-6 text-slate-500">Feedback is not currently available.</p>}</section></aside>
    </section>
  </div>;
};

function TrackingError({ error, retry, back }: { error: ApiError | null; retry: () => void; back: () => void }) {
  const notFound = error?.status === 404;
  const unauthorized = error?.status === 401 || error?.status === 403;
  return <div className="py-8"><EmptyState icon={AlertCircle} title={notFound ? "Application unavailable" : unauthorized ? "Unable to access this application" : "Status information temporarily unavailable"} description={notFound ? "This application is not available to the signed-in candidate account." : unauthorized ? "Sign in with the candidate account that submitted this application, then try again." : "The latest application status could not be retrieved."} actionLabel={notFound || unauthorized ? "Back to my applications" : "Try again"} onAction={notFound || unauthorized ? back : retry} /></div>;
}

function Milestone({ milestone }: { milestone: { label: string; state: CandidateMilestoneState } }) {
  const caption = milestone.state === "complete" ? "Completed" : milestone.state === "current" ? "In progress" : milestone.state === "unavailable" ? "Not available" : "Pending";
  const colour = milestone.state === "complete" ? "bg-emerald-100 text-emerald-700" : milestone.state === "current" ? "bg-indigo-100 text-indigo-700" : "bg-slate-100 text-slate-400";
  return <div className="relative flex gap-3 sm:block sm:text-center"><span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full sm:mx-auto ${colour}`}>{milestone.state === "complete" ? <Check className="h-4 w-4" /> : milestone.state === "current" ? <Clock3 className="h-4 w-4" /> : <Circle className="h-3.5 w-3.5" />}</span><div className="sm:mt-3"><p className="text-sm font-medium text-slate-700">{milestone.label}</p><p className={`mt-0.5 text-xs ${milestone.state === "complete" ? "text-emerald-700" : milestone.state === "current" ? "text-indigo-700" : "text-slate-500"}`}>{caption}</p></div></div>;
}

function Detail({ label, value }: { label: string; value: string }) { return <div className="flex items-center justify-between gap-4 py-2.5"><dt className="text-slate-500">{label}</dt><dd className="text-right text-slate-700">{value}</dd></div>; }

function StatusBadge({ label, tone }: { label: string; tone: CandidateStatusTone }) { const classes: Record<CandidateStatusTone, string> = { indigo: "bg-indigo-50 text-indigo-700", emerald: "bg-emerald-50 text-emerald-700", slate: "bg-slate-100 text-slate-700", amber: "bg-amber-50 text-amber-800", rose: "bg-rose-50 text-rose-700" }; return <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${classes[tone]}`}>{label}</span>; }
function updateTone(tone: CandidateStatusTone) { return tone === "emerald" ? "border-emerald-200 bg-emerald-50/60 text-emerald-950" : tone === "amber" ? "border-amber-200 bg-amber-50/60 text-amber-950" : tone === "rose" ? "border-rose-200 bg-rose-50/60 text-rose-950" : tone === "slate" ? "border-slate-200 bg-slate-50 text-slate-900" : "border-indigo-200 bg-indigo-50/60 text-indigo-950"; }
function UpdateIcon({ tone }: { tone: CandidateStatusTone }) { return tone === "emerald" ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : tone === "rose" ? <AlertCircle className="h-5 w-5 text-rose-600" /> : tone === "amber" ? <Clock3 className="h-5 w-5 text-amber-600" /> : <Clock3 className="h-5 w-5 text-indigo-600" />; }
