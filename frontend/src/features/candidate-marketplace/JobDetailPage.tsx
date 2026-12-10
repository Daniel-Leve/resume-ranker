import React from "react";
import ReactMarkdown from "react-markdown";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, BriefcaseBusiness, CalendarDays, Copy, FileText, LockKeyhole } from "lucide-react";
import { marketplaceApi } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { EmptyState } from "../../components/shared/EmptyState";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { useToast } from "../../components/ui/toast";
import { formatDate } from "../../lib/utils";
import { isJobAcceptingApplications } from "../candidate-applications/applicationSubmissionData";
import { formatJobDescription } from "./marketplaceData";

export const JobDetailPage: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const jobQuery = useQuery({
    queryKey: ["public-job", jobId],
    queryFn: () => marketplaceApi.getPublicJob(jobId!),
    enabled: Boolean(jobId),
  });
  const job = jobQuery.data;
  const acceptingApplications = isJobAcceptingApplications(job?.status);

  const copyJobLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast({ title: "Job link copied", description: "The public job link is ready to share.", variant: "success" });
    } catch {
      toast({ title: "Unable to copy the link", description: "Copy the address from your browser to share this job.", variant: "destructive" });
    }
  };

  if (jobQuery.isLoading) return <div className="flex min-h-[55vh] items-center justify-center"><LoadingSpinner size="lg" text="Loading job details…" /></div>;
  if (jobQuery.isError || !job) return <EmptyState title="Job not found" description="This job posting is unavailable or no longer published." actionLabel="Back to job openings" onAction={() => navigate("/jobs")} />;

  const apply = () => navigate(`/jobs/${job.job_id}/apply`);

  return <div className="space-y-5 pb-4">
    <Link to="/jobs" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-indigo-700"><ArrowLeft className="h-4 w-4" />Back to job openings</Link>

    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-7">
      <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><BriefcaseBusiness className="h-7 w-7" /></span>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{job.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2.5 text-xs text-slate-500">
              <Badge variant={acceptingApplications ? "success" : "secondary"}>{acceptingApplications ? "Accepting applications" : job.status === "ARCHIVED" ? "Archived" : "Applications closed"}</Badge>
              {job.created_at && <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />Posted {formatDate(job.created_at)}</span>}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 md:justify-end">
          <Button type="button" variant="outline" size="sm" onClick={() => void copyJobLink()}><Copy className="mr-1.5 h-4 w-4" />Copy job link</Button>
          <Button type="button" onClick={apply} disabled={!acceptingApplications}><ArrowRight className="mr-1.5 h-4 w-4" />Apply for this role</Button>
        </div>
      </div>
      {!acceptingApplications && <p className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">This job is not currently accepting applications.</p>}
    </section>

    <section className="grid gap-5 lg:grid-cols-[minmax(0,1.85fr)_minmax(280px,0.85fr)]">
      <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-7">
        <h2 className="border-b border-slate-200 pb-3 text-lg font-semibold text-slate-900">Job description</h2>
        <div className="prose prose-slate mt-5 max-w-none text-sm leading-7 prose-headings:font-semibold prose-headings:text-slate-900 prose-h1:text-xl prose-h2:text-lg prose-h3:text-base prose-p:text-slate-600 prose-li:text-slate-600 prose-a:text-indigo-700">
          <ReactMarkdown>{formatJobDescription(job.description) || "No job description was provided."}</ReactMarkdown>
        </div>
      </article>

      <aside className="space-y-4">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <h2 className="text-base font-semibold text-slate-900">Ready to apply?</h2>
          <p className="mt-1 text-sm leading-6 text-slate-500">Sign in to your candidate account, then submit your current resume as a PDF.</p>
          <ol className="mt-5 space-y-4 text-sm text-slate-600">
            <li className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700">1</span><span>Sign in or create a candidate account.</span></li>
            <li className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700">2</span><span>Upload your current PDF resume.</span></li>
            <li className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700">3</span><span>Follow available updates in My applications.</span></li>
          </ol>
          <Button type="button" className="mt-6 w-full" onClick={apply} disabled={!acceptingApplications}>Apply now <ArrowRight className="ml-1.5 h-4 w-4" /></Button>
        </section>
        <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
          <div className="flex items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-indigo-600 shadow-sm"><LockKeyhole className="h-4 w-4" /></span><div><h2 className="text-sm font-semibold text-slate-900">How your application is reviewed</h2><p className="mt-2 text-sm leading-6 text-slate-600">Your resume is assessed against job-related requirements using AI-assisted screening. Recruiters remain responsible for final selection decisions.</p></div></div>
        </section>
        <section className="rounded-xl border border-slate-200 bg-white p-4 text-xs leading-5 text-slate-500"><p className="flex items-center gap-2 font-medium text-slate-700"><FileText className="h-4 w-4 text-indigo-600" />PDF resume required</p><p className="mt-1">Use a single current resume for this application.</p></section>
      </aside>
    </section>
  </div>;
};
