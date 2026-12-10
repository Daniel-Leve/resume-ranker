import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, BriefcaseBusiness, Calendar, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { marketplaceApi } from "../../lib/api";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { EmptyState } from "../../components/shared/EmptyState";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { formatDate } from "../../lib/utils";
import { useAuth } from "../auth/AuthContext";
import { jobInitials, previewDescription, sortMarketplaceJobs, type MarketplaceSort } from "./marketplaceData";

const PAGE_SIZE = 12;

export const JobMarketplacePage: React.FC = () => {
  const navigate = useNavigate();
  const { candidate } = useAuth();
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<MarketplaceSort>("NEWEST");
  const [skip, setSkip] = useState(0);
  const jobsQuery = useQuery({ queryKey: ["public-jobs", query, { limit: PAGE_SIZE, skip }], queryFn: () => marketplaceApi.getPublicJobs(query, { limit: PAGE_SIZE, skip }), staleTime: 60_000, placeholderData: (previous) => previous });
  const result = jobsQuery.data;
  const jobs = useMemo(() => sortMarketplaceJobs(result?.jobs ?? [], sort), [result?.jobs, sort]);
  const total = result?.total ?? 0;
  const page = Math.floor(skip / PAGE_SIZE) + 1;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const submitSearch = (event: React.FormEvent) => { event.preventDefault(); setSkip(0); setQuery(searchInput.trim()); };
  const clearSearch = () => { setSearchInput(""); setQuery(""); setSkip(0); };
  const myApplications = () => navigate(candidate ? "/candidate/dashboard" : "/candidate/login");

  return <div className="space-y-8">
    <section className="relative overflow-hidden rounded-2xl border border-indigo-100 bg-indigo-50 px-5 py-9 sm:px-8 sm:py-11"><span className="absolute -right-16 -top-24 h-64 w-64 rounded-full bg-indigo-100/70" aria-hidden="true" /><span className="absolute -bottom-20 -left-10 h-40 w-40 rounded-full bg-violet-100/60" aria-hidden="true" /><div className="relative mx-auto max-w-3xl text-center"><p className="inline-flex rounded-full bg-white px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-indigo-600">Your next career opportunity</p><h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">Find your next opportunity.</h1><p className="mt-2 text-sm leading-6 text-slate-600 sm:text-base">Explore open roles, apply with your resume and track your recruitment journey.</p><form onSubmit={submitSearch} className="mx-auto mt-6 flex max-w-2xl flex-col gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.06)] sm:flex-row"><div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" /><Input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search by job title or keyword" className="h-10 border-0 pl-10 shadow-none focus-visible:ring-0" aria-label="Search job titles and descriptions" /></div><Button type="submit" className="h-10">Search jobs</Button></form></div></section>

    <section><div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="text-2xl font-semibold tracking-tight text-slate-900">Explore open positions</h2><p className="mt-1 text-sm text-slate-500">Discover available opportunities from recruiting organizations.</p></div><div className="flex items-center gap-2"><label htmlFor="marketplace-sort" className="sr-only">Sort positions</label><select id="marketplace-sort" value={sort} onChange={(event) => setSort(event.target.value as MarketplaceSort)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-600 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"><option value="NEWEST">Newest first</option><option value="OLDEST">Oldest first</option><option value="TITLE">Job title</option></select>{query && <Button variant="ghost" size="sm" onClick={clearSearch}>Clear search</Button>}</div></div>{result && <p className="mt-3 text-xs text-slate-500">{total ? `Showing ${skip + 1}–${Math.min(skip + jobs.length, total)} of ${total} available positions` : "No available positions"}{sort !== "NEWEST" ? " · Sorting applies to this loaded page." : ""}</p>}</section>

    {jobsQuery.isLoading && !result ? <div className="flex min-h-80 items-center justify-center"><LoadingSpinner size="lg" text="Loading open positions…" /></div> : jobsQuery.isError ? <EmptyState icon={BriefcaseBusiness} title="Unable to load open positions" description="The public marketplace request failed. No fallback jobs are being shown." actionLabel="Try again" onAction={() => void jobsQuery.refetch()} /> : jobs.length === 0 ? <EmptyState icon={BriefcaseBusiness} title={query ? "No positions match your search" : "No open positions available"} description={query ? "Try a different job title or keyword." : "Check back when recruiting organizations publish new roles."} actionLabel={query ? "Clear search" : undefined} onAction={query ? clearSearch : undefined} /> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{jobs.map((job) => { const preview = previewDescription(job.description); return <article key={job.job_id} className="flex min-h-72 flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-[0_8px_20px_rgba(15,23,42,0.08)]"><div className="flex items-start justify-between gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-indigo-50 text-xs font-semibold text-indigo-700">{jobInitials(job.title)}</span><Badge variant="success">Open</Badge></div><h3 className="mt-4 line-clamp-2 text-lg font-semibold leading-6 text-slate-900">{job.title}</h3>{job.tenant_name && <p className="mt-1 truncate text-sm text-slate-500">{job.tenant_name}</p>}<p className="mt-4 line-clamp-3 flex-1 text-sm leading-6 text-slate-600">{preview || "Description not provided."}</p><div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4"><span className="flex items-center gap-1.5 text-xs text-slate-500">{job.created_at ? <><Calendar className="h-3.5 w-3.5" />{formatDate(job.created_at)}</> : "Publication date not provided"}</span><Link to={`/jobs/${job.job_id}`} className="inline-flex items-center text-sm font-medium text-indigo-600 hover:text-indigo-700">View job <ArrowRight className="ml-1 h-4 w-4" /></Link></div></article>; })}</div>}
    {total > PAGE_SIZE && <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3"><Button variant="outline" size="sm" disabled={skip === 0 || jobsQuery.isFetching} onClick={() => setSkip(Math.max(0, skip - PAGE_SIZE))}><ChevronLeft className="mr-1 h-4 w-4" />Previous</Button><span className="text-sm text-slate-600">Page {page} of {lastPage}</span><Button variant="outline" size="sm" disabled={page >= lastPage || jobsQuery.isFetching} onClick={() => setSkip(skip + PAGE_SIZE)}>Next<ChevronRight className="ml-1 h-4 w-4" /></Button></div>}
    <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-base font-semibold text-slate-900">Already applied for a role?</h2><p className="mt-1 text-sm text-slate-500">Sign in to track your applications and available recruitment updates.</p></div><Button variant="outline" onClick={myApplications}>My applications <ArrowRight className="ml-1.5 h-4 w-4" /></Button></section>
  </div>;
};
