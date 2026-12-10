import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, ArrowRight, BriefcaseBusiness, CheckCircle2, CircleAlert, Clock3, Lightbulb, TrendingUp } from "lucide-react";
import { candidateApi, type ApiError } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { EmptyState } from "../../components/shared/EmptyState";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { formatDate } from "../../lib/utils";
import { useAuth } from "../auth/AuthContext";
import { applicationOrganization, extractCandidateFeedback, feedbackAvailability } from "./candidateFeedbackData";

export const CandidateFeedbackPage: React.FC = () => {
  const { jobId, applicationId } = useParams<{ jobId: string; applicationId: string }>();
  const navigate = useNavigate();
  const { candidateUser } = useAuth();
  const applicationQuery = useQuery({ queryKey: ["candidate-application", candidateUser?.sub, applicationId], queryFn: () => candidateApi.getOwnedApplication(applicationId!), enabled: Boolean(candidateUser?.sub && applicationId), retry: false });
  const feedbackQuery = useQuery({ queryKey: ["candidate-feedback", candidateUser?.sub, applicationId], queryFn: () => candidateApi.getApplicationFeedback(jobId!, applicationId!), enabled: Boolean(candidateUser?.sub && jobId && applicationId), retry: false });

  if (!jobId || !applicationId) return <div className="py-8"><EmptyState title="Choose an application" description="Open feedback from one of your candidate-owned applications." actionLabel="Go to my applications" onAction={() => navigate("/candidate/dashboard")} /></div>;
  if (applicationQuery.isLoading || feedbackQuery.isLoading) return <div className="flex min-h-[55vh] items-center justify-center"><LoadingSpinner size="lg" text="Loading application feedback…" /></div>;
  if (applicationQuery.isError || !applicationQuery.data) return <ApplicationUnavailable error={applicationQuery.error as ApiError | null} retry={() => void applicationQuery.refetch()} back={() => navigate("/candidate/dashboard")} />;

  const application = applicationQuery.data;
  const feedbackError = feedbackQuery.error as ApiError | null;
  const availability = feedbackAvailability(application, feedbackQuery.data, feedbackError?.status);
  const organization = applicationOrganization(application);
  const sections = feedbackQuery.data ? extractCandidateFeedback(feedbackQuery.data) : undefined;

  return <div className="mx-auto max-w-[1040px] space-y-5 pb-5">
    <Link to="/candidate/dashboard" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-indigo-700"><ArrowLeft className="h-4 w-4" />Back to my applications</Link>
    <header><h1 className="text-3xl font-semibold tracking-tight text-slate-900">Your application feedback</h1><p className="mt-1 text-sm text-slate-500">Understand your assessment and prepare for future opportunities.</p></header>
    <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-start gap-3"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><BriefcaseBusiness className="h-6 w-6" /></span><div className="min-w-0"><h2 className="truncate text-lg font-semibold text-slate-900">{application.job_title || "Job application"}</h2>{organization && <p className="mt-0.5 truncate text-sm text-slate-500">{organization}</p>}<p className="mt-1 text-xs text-slate-500">Applied {application.created_at ? formatDate(application.created_at) : "date not provided"}</p></div></div><DecisionBadge decision={application.decision} /></section>
    {availability === "REPORT" && sections ? <FeedbackReport sections={sections} onBrowse={() => navigate("/jobs")} /> : <FeedbackState availability={availability === "REPORT" ? "UNAVAILABLE" : availability} application={application} feedbackMessage={feedbackQuery.data?.message} feedbackError={feedbackError} onTrack={() => navigate(`/track?jobId=${encodeURIComponent(application.job_id)}&appId=${encodeURIComponent(application.application_id)}`)} onBrowse={() => navigate("/jobs")} onRetry={() => void feedbackQuery.refetch()} />}
  </div>;
};

function FeedbackReport({ sections, onBrowse }: { sections: ReturnType<typeof extractCandidateFeedback>; onBrowse: () => void }) {
  return <>
    {sections.overview && <section className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-5"><h2 className="text-base font-semibold text-slate-900">Your assessment at a glance</h2><p className="mt-2 text-sm leading-6 text-slate-600">{sections.overview}</p></section>}
    <section className="grid gap-5 md:grid-cols-2"><FeedbackList title="Your demonstrated strengths" empty="No demonstrated strengths were included in this feedback." items={sections.strengths} tone="strength" /><FeedbackList title="Areas for improvement" empty="No specific improvement areas were included in this feedback." items={sections.gaps} tone="improvement" /></section>
    {sections.recommendations.length > 0 && <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><h2 className="text-base font-semibold text-slate-900">Recommended next steps</h2><ol className="mt-4 space-y-3">{sections.recommendations.map((item, index) => <li key={`${index}-${item}`} className="flex gap-3 text-sm leading-6 text-slate-600"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-indigo-50 text-[11px] font-semibold text-indigo-700">{index + 1}</span><span>{item}</span></li>)}</ol></section>}
    <footer className="flex flex-col gap-4 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between"><p className="max-w-2xl text-xs leading-5 text-slate-500">This feedback is based on your submitted resume and the requirements of this particular role. It does not represent a comprehensive assessment of your abilities or future potential.</p><Button onClick={onBrowse}>Explore other jobs <ArrowRight className="ml-1.5 h-4 w-4" /></Button></footer>
  </>;
}

function ApplicationUnavailable({ error, retry, back }: { error: ApiError | null; retry: () => void; back: () => void }) {
  const unavailable = error?.status === 404;
  const unauthorized = error?.status === 401 || error?.status === 403;
  return <div className="py-8"><EmptyState icon={AlertCircle} title={unavailable ? "Application unavailable" : unauthorized ? "Unable to access this application" : "Application information temporarily unavailable"} description={unavailable ? "This application is not available to the signed-in candidate account." : unauthorized ? "Sign in with the candidate account that submitted this application, then try again." : "The application information could not be retrieved."} actionLabel={unavailable || unauthorized ? "Back to my applications" : "Try again"} onAction={unavailable || unauthorized ? back : retry} /></div>;
}

function FeedbackList({ title, empty, items, tone }: { title: string; empty: string; items: string[]; tone: "strength" | "improvement" }) {
  const strength = tone === "strength";
  return <section className={`rounded-xl border bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${strength ? "border-emerald-100" : "border-amber-100"}`}><div className="flex items-center gap-2"><span className={`grid h-8 w-8 place-items-center rounded-full ${strength ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-700"}`}>{strength ? <TrendingUp className="h-4 w-4" /> : <Lightbulb className="h-4 w-4" />}</span><h2 className="text-base font-semibold text-slate-900">{title}</h2></div>{items.length ? <ul className="mt-5 space-y-3">{items.map((item, index) => <li key={`${index}-${item}`} className="flex gap-2.5 text-sm leading-6 text-slate-600">{strength ? <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-emerald-600" /> : <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-amber-500" />}<span>{item}</span></li>)}</ul> : <p className="mt-4 text-sm leading-6 text-slate-500">{empty}</p>}</section>;
}

function FeedbackState({ availability, application, feedbackMessage, feedbackError, onTrack, onBrowse, onRetry }: { availability: "SHORTLISTED" | "DECISION_PENDING" | "UNAVAILABLE"; application: import("../../types").CandidateApplication; feedbackMessage?: string; feedbackError: ApiError | null; onTrack: () => void; onBrowse: () => void; onRetry: () => void }) {
  const unauthorized = feedbackError?.status === 401 || feedbackError?.status === 403;
  if (unauthorized) return <EmptyState icon={AlertCircle} title="Unable to access feedback" description="Feedback can only be viewed from the candidate account that submitted this application." actionLabel="Back to my applications" onAction={onTrack} />;
  if (availability === "DECISION_PENDING") return <FeedbackNotice icon={Clock3} title="Awaiting a recruitment decision" description="A final recruitment decision is not available yet. Track this application for further updates." action="Track application" onAction={onTrack} />;
  if (availability === "SHORTLISTED") return <FeedbackNotice icon={CheckCircle2} title="You have been shortlisted" description={feedbackMessage || "Your application has been shortlisted for further consideration. No personalized feedback report is available for this application."} action="Track application" onAction={onTrack} />;
  if (feedbackError && feedbackError.status !== 404) return <FeedbackNotice icon={CircleAlert} title="Feedback temporarily unavailable" description="The feedback report could not be retrieved. You can try again without changing your application." action="Try again" onAction={onRetry} />;
  return <FeedbackNotice icon={Clock3} title="Feedback is not currently available" description="A feedback report has not been made available for this application." action="Explore other jobs" onAction={onBrowse} />;
}

function FeedbackNotice({ icon: Icon, title, description, action, onAction }: { icon: typeof Clock3; title: string; description: string; action: string; onAction: () => void }) { return <section className="rounded-xl border border-slate-200 bg-white p-6 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-indigo-50 text-indigo-600"><Icon className="h-6 w-6" /></span><h2 className="mt-4 text-lg font-semibold text-slate-900">{title}</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">{description}</p><Button className="mt-5" variant="outline" onClick={onAction}>{action}<ArrowRight className="ml-1.5 h-4 w-4" /></Button></section>; }

function DecisionBadge({ decision }: { decision?: string }) { const shortlisted = decision === "SHORTLISTED"; const rejected = decision === "REJECTED"; return <span className={`w-fit rounded-full px-3 py-1 text-xs font-medium ${shortlisted ? "bg-emerald-50 text-emerald-700" : rejected ? "bg-slate-100 text-slate-700" : "bg-amber-50 text-amber-800"}`}>{shortlisted ? "Shortlisted" : rejected ? "Not selected" : "Decision pending"}</span>; }
