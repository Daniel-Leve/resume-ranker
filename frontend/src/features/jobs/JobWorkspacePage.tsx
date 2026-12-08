import React from "react";
import { Link, NavLink, Outlet, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BriefcaseBusiness } from "lucide-react";
import { recruiterApi } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/EmptyState";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import { presentStatus } from "@/lib/status";

const tabs = ["Overview", "Applications", "Rubric", "Screening", "Review queue"] as const;
const paths: Record<(typeof tabs)[number], string> = { Overview: ".", Applications: "applications", Rubric: "rubric", Screening: "candidates", "Review queue": "review-queue" };

export const JobWorkspacePage: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const query = useQuery({ queryKey: ["job-detail", jobId], queryFn: () => recruiterApi.getJob(jobId!), enabled: !!jobId });
  if (query.isLoading) return <LoadingSpinner size="lg" text="Loading job workspace…" className="py-24" />;
  if (query.isError || !query.data) return <EmptyState title="Unable to load this job" description="The job may be unavailable to your organization." actionLabel="Back to jobs" onAction={() => history.back()} />;
  const job = query.data;
  return <div className="workspace-page"><section className="rounded-lg border border-border bg-card p-5 sm:p-6"><div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between"><div><p className="flex items-center gap-2 text-sm text-muted-foreground"><BriefcaseBusiness className="h-4 w-4" />Job workspace</p><h1 className="mt-2 text-2xl font-semibold tracking-tight">{job.title}</h1><div className="mt-3 flex flex-wrap gap-2"><Badge variant={presentStatus(job.status).tone === "success" ? "success" : "secondary"}>{presentStatus(job.status).label}</Badge>{typeof job.final_shortlisted_candidates_count === "number" && <Badge variant="outline">Target shortlist: {job.final_shortlisted_candidates_count}</Badge>}</div></div><Link to={`/jobs/${job.job_id}`} target="_blank"><Button variant="outline">View public posting</Button></Link></div><nav className="mt-6 flex gap-1 overflow-x-auto border-t pt-4" aria-label="Job workspace sections">{tabs.map((tab) => <NavLink end={tab === "Overview"} key={tab} to={paths[tab]} className={({ isActive }) => `whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium ${isActive ? "bg-indigo-50 text-indigo-700" : "text-muted-foreground hover:text-foreground"}`}>{tab}</NavLink>)}</nav></section><Outlet /></div>;
};

export const JobOverviewPage: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const job = useQuery({ queryKey: ["job-detail", jobId], queryFn: () => recruiterApi.getJob(jobId!), enabled: !!jobId }).data;
  const apps = useQuery({ queryKey: ["job-applications", jobId, 0], queryFn: () => recruiterApi.getApplications(jobId!, { limit: 25, skip: 0 }), enabled: !!jobId }).data;
  const rubric = useQuery({ queryKey: ["rubric", jobId], queryFn: () => recruiterApi.getRubric(jobId!), enabled: !!jobId, retry: false }).data;
  if (!job) return null;
  const indexed = apps?.applications.filter((application) => application.phase2_status === "INDEXED").length;
  return <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]"><Card><CardContent className="p-6"><h2 className="text-lg font-semibold">Job description</h2><p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">{job.description}</p></CardContent></Card><div className="space-y-4"><Card><CardContent className="p-5"><h2 className="text-sm font-semibold">Job readiness</h2><ul className="mt-4 space-y-3 text-sm text-muted-foreground"><li>• Job is {presentStatus(job.status).label.toLowerCase()}</li><li>• Applications received: {apps?.total ?? "Unavailable"}</li><li>• Indexed applications on this page: {indexed ?? "Unavailable"}</li><li>• Rubric: {rubric ? presentStatus(rubric.status).label : "Not generated"}</li></ul></CardContent></Card><Card><CardContent className="p-5"><h2 className="text-sm font-semibold">Scope note</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">Application totals come from the job API. Indexed counts reflect the loaded page and are not used as an organization-wide metric.</p></CardContent></Card></div></div>;
};
