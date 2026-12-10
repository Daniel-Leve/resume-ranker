import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { ArrowRight, BriefcaseBusiness, CheckCircle2, ChevronLeft, ChevronRight, CircleAlert, Clock3, RefreshCw, XCircle } from "lucide-react";
import { candidateApi } from "../../lib/api";
import type { CandidateApplication } from "../../types";
import { Button } from "../../components/ui/button";
import { EmptyState } from "../../components/shared/EmptyState";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { formatDate } from "../../lib/utils";
import { useAuth } from "../auth/AuthContext";
import { applicationInitials, candidateDashboardMetrics, filterCandidateApplications, presentCandidateApplication, shouldPollCandidateApplication, type CandidateApplicationFilter, type CandidateStatusTone } from "./candidateDashboardData";

const PAGE_SIZE = 20;

export const CandidateDashboardPage: React.FC = () => {
  const { candidateUser } = useAuth();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<CandidateApplicationFilter>("ALL");
  const [skip, setSkip] = useState(0);
  const applicationsQuery = useQuery({
    queryKey: ["candidate-applications", candidateUser?.sub, { limit: PAGE_SIZE, skip }],
    queryFn: () => candidateApi.getMyApplications({ limit: PAGE_SIZE, skip }),
    enabled: Boolean(candidateUser?.sub),
    refetchInterval: (query) => query.state.data?.applications.some(shouldPollCandidateApplication) ? 30_000 : false,
  });
  const page = applicationsQuery.data;
  const applications = page?.applications || [];
  const total = page?.total ?? 0;
  const allApplicationsLoaded = skip === 0 && applications.length === total;
  const metrics = candidateDashboardMetrics(applications, total, allApplicationsLoaded);
  const visibleApplications = useMemo(() => filterCandidateApplications(applications, filter), [applications, filter]);
  const safeDisplayName = candidateUser?.name && candidateUser.name !== candidateUser.email.split("@")[0] ? candidateUser.name : null;
  const start = total ? skip + 1 : 0;
  const end = Math.min(skip + applications.length, total);
  const filterCounts = {
    ALL: applications.length,
    IN_PROGRESS: filterCandidateApplications(applications, "IN_PROGRESS").length,
    SHORTLISTED: filterCandidateApplications(applications, "SHORTLISTED").length,
    NOT_SELECTED: filterCandidateApplications(applications, "NOT_SELECTED").length,
  };

  if (applicationsQuery.isLoading) return <div className="flex min-h-[55vh] items-center justify-center"><LoadingSpinner size="lg" text="Loading your applications…" /></div>;
  if (applicationsQuery.isError) return <EmptyState icon={CircleAlert} title="Unable to load your applications" description="Your application list could not be retrieved. No application information is being shown." actionLabel="Try again" onAction={() => void applicationsQuery.refetch()} />;

  return <div className="space-y-5 pb-5">
    <section className="flex flex-col gap-5 rounded-xl border border-indigo-100 bg-indigo-50/70 px-5 py-6 sm:px-7 md:flex-row md:items-center md:justify-between">
      <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">Your career journey</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{safeDisplayName ? `Welcome back, ${safeDisplayName}` : "Welcome back"}</h1><p className="mt-1 text-sm text-slate-500">Keep track of your applications and discover your next opportunity.</p></div>
      <Button onClick={() => navigate("/jobs")}>Browse jobs <ArrowRight className="ml-1.5 h-4 w-4" /></Button>
    </section>

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Application summary">
      <Metric label="Total applications" value={metrics.total} detail={allApplicationsLoaded ? "Submitted applications" : "All submitted applications"} tone="indigo" icon={BriefcaseBusiness} />
      <Metric label="In progress" value={metrics.inProgress} detail={allApplicationsLoaded ? "Awaiting recruitment updates" : "Unavailable for this page"} tone="indigo" icon={Clock3} />
      <Metric label="Shortlisted" value={metrics.shortlisted} detail={allApplicationsLoaded ? "Confirmed decisions" : "Unavailable for this page"} tone="emerald" icon={CheckCircle2} />
      <Metric label="Not selected" value={metrics.notSelected} detail={allApplicationsLoaded ? "Confirmed decisions" : "Unavailable for this page"} tone="slate" icon={XCircle} />
    </section>

    <section>
      <header className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="text-xl font-semibold text-slate-900">My applications</h2><p className="mt-1 text-sm text-slate-500">View your submitted applications and their latest updates.</p></div><Button variant="outline" size="sm" disabled={applicationsQuery.isFetching} onClick={() => void applicationsQuery.refetch()}><RefreshCw className={`mr-1.5 h-4 w-4 ${applicationsQuery.isFetching ? "animate-spin" : ""}`} />Refresh</Button></header>
      {total === 0 ? <div className="mt-5"><EmptyState icon={BriefcaseBusiness} title="No applications yet" description="Explore available job openings and submit your first application." actionLabel="Browse jobs" onAction={() => navigate("/jobs")} /></div>
        : <><div className="mt-4 flex overflow-x-auto rounded-xl border border-slate-200 bg-white p-1" role="tablist" aria-label="Application filters">
          <FilterTab filter={filter} setFilter={setFilter} value="ALL" count={filterCounts.ALL} label="All" />
          <FilterTab filter={filter} setFilter={setFilter} value="IN_PROGRESS" count={filterCounts.IN_PROGRESS} label="In progress" />
          <FilterTab filter={filter} setFilter={setFilter} value="SHORTLISTED" count={filterCounts.SHORTLISTED} label="Shortlisted" />
          <FilterTab filter={filter} setFilter={setFilter} value="NOT_SELECTED" count={filterCounts.NOT_SELECTED} label="Not selected" />
        </div>
        {!allApplicationsLoaded && <p className="mt-2 text-xs text-slate-500">Filters apply to the loaded page. Showing {start}–{end} of {total} applications.</p>}
        <div className="mt-3 space-y-3">{visibleApplications.length ? visibleApplications.map((application) => <ApplicationCard key={application.application_id} application={application} onTrack={() => navigate(`/track?jobId=${encodeURIComponent(application.job_id)}&appId=${encodeURIComponent(application.application_id)}`)} onFeedback={() => navigate(`/candidate/feedback/${application.job_id}/${application.application_id}`)} />) : <EmptyState title="No applications match this filter" description="Try another status filter or return to all applications." actionLabel="Show all applications" onAction={() => setFilter("ALL")} />}</div>
        <footer className="mt-4 flex flex-col gap-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between"><span>Showing {start}–{end} of {total} applications.</span><div className="flex gap-2"><Button variant="outline" size="sm" disabled={skip === 0 || applicationsQuery.isFetching} onClick={() => setSkip((current) => Math.max(0, current - PAGE_SIZE))}><ChevronLeft className="mr-1 h-3.5 w-3.5" />Previous</Button><Button variant="outline" size="sm" disabled={skip + PAGE_SIZE >= total || applicationsQuery.isFetching} onClick={() => setSkip((current) => current + PAGE_SIZE)}>Next<ChevronRight className="ml-1 h-3.5 w-3.5" /></Button></div></footer>
      </>}
    </section>
  </div>;
};

function Metric({ label, value, detail, tone, icon: Icon }: { label: string; value: number | undefined; detail: string; tone: "indigo" | "emerald" | "slate"; icon: typeof BriefcaseBusiness }) {
  const colour = tone === "emerald" ? "text-emerald-600" : tone === "slate" ? "text-slate-500" : "text-indigo-600";
  const dot = tone === "emerald" ? "bg-emerald-500" : tone === "slate" ? "bg-slate-500" : "bg-indigo-500";
  return <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><div className="flex items-center justify-between"><p className="text-sm text-slate-500">{label}</p><span className={`h-2.5 w-2.5 rounded-full ${dot}`} /></div><p className={`mt-2 text-3xl font-semibold tracking-tight ${value === undefined ? "text-slate-400" : "text-slate-900"}`}>{value === undefined ? "—" : value}</p><p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500"><Icon className={`h-3.5 w-3.5 ${colour}`} />{detail}</p></article>;
}

function FilterTab({ filter, setFilter, value, count, label }: { filter: CandidateApplicationFilter; setFilter: (filter: CandidateApplicationFilter) => void; value: CandidateApplicationFilter; count: number; label: string }) {
  const active = filter === value;
  return <button type="button" role="tab" aria-selected={active} onClick={() => setFilter(value)} className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${active ? "bg-indigo-50 text-indigo-700" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>{label} ({count})</button>;
}

function ApplicationCard({ application, onTrack, onFeedback }: { application: CandidateApplication; onTrack: () => void; onFeedback: () => void }) {
  const presentation = presentCandidateApplication(application);
  const tone: Record<CandidateStatusTone, string> = { indigo: "border-indigo-200 bg-indigo-50 text-indigo-700", emerald: "border-emerald-200 bg-emerald-50 text-emerald-700", slate: "border-slate-200 bg-slate-100 text-slate-700", amber: "border-amber-200 bg-amber-50 text-amber-800", rose: "border-rose-200 bg-rose-50 text-rose-700" };
  const organization = application.tenant_name && application.tenant_name !== "Hiring Company" ? application.tenant_name : undefined;
  return <article className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-indigo-50 text-xs font-semibold text-indigo-700">{applicationInitials(application.job_title)}</span><div className="min-w-0"><h3 className="truncate text-sm font-semibold text-slate-900">{application.job_title || "Job application"}</h3>{organization && <p className="mt-0.5 truncate text-xs text-slate-500">{organization}</p>}<p className="mt-1 text-xs text-slate-500">Applied {application.created_at ? formatDate(application.created_at) : "date not provided"}</p></div></div><div className="flex flex-col gap-2 sm:items-end"><span className={`inline-flex w-fit rounded-full border px-2.5 py-1 text-xs font-medium ${tone[presentation.tone]}`}>{presentation.label}</span><p className="text-xs text-slate-500">{presentation.detail}</p></div><Button variant={application.has_feedback ? "default" : "outline"} size="sm" onClick={application.has_feedback ? onFeedback : onTrack}>{application.has_feedback ? "View feedback" : "Track application"}<ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Button></article>;
}
