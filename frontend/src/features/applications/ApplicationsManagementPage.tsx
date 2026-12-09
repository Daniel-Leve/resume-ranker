import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArrowRight, ChevronLeft, ChevronRight, Download, FileText, Loader2, RefreshCw, Search, X } from "lucide-react";
import { recruiterApi } from "../../lib/api";
import type { CandidateApplication } from "../../types";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import { Dialog, DialogContent } from "../../components/ui/dialog";
import { EmptyState } from "../../components/shared/EmptyState";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../components/ui/table";
import { useToast } from "../../components/ui/toast";
import { formatDate } from "../../lib/utils";
import { presentStatus } from "../../lib/status";
import { getApplicationMetrics, getInitials, getProcessingState, type ApplicationProcessingState } from "./applicationData";

const PAGE_SIZE = 25;
type StatusFilter = "ALL" | ApplicationProcessingState;

const processingCopy: Record<ApplicationProcessingState, string> = {
  PENDING_UPLOAD: "Resume pending upload",
  UPLOADED: "Resume uploaded",
  PROCESSING: "Processing resume",
  INDEXED: "Ready for screening",
  FAILED: "Processing failed",
  ARCHIVED: "Archived",
};

const processingBadge = (state: ApplicationProcessingState) => {
  const variant = state === "INDEXED" ? "success" : state === "FAILED" ? "danger" : state === "PROCESSING" || state === "UPLOADED" ? "info" : state === "ARCHIVED" ? "outline" : "warning";
  return <Badge variant={variant}>{processingCopy[state]}</Badge>;
};

const decisionBadge = (decision?: string) => {
  if (decision === "SHORTLISTED") return <Badge variant="success">Shortlisted</Badge>;
  if (decision === "REJECTED") return <Badge variant="danger">Rejected</Badge>;
  return <span className="text-xs text-slate-500">Undecided</span>;
};

const MetricCard: React.FC<{ label: string; value: number | string; detail: string; tone: "indigo" | "green" | "blue" | "rose" }> = ({ label, value, detail, tone }) => {
  const dot = { indigo: "bg-indigo-500", green: "bg-emerald-500", blue: "bg-blue-500", rose: "bg-rose-500" }[tone];
  return <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><div className="flex items-center justify-between"><p className="text-sm font-medium text-slate-500">{label}</p><span className={`h-2.5 w-2.5 rounded-full ${dot}`} aria-hidden="true" /></div><p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">{value}</p><p className="mt-2 text-xs text-slate-500">{detail}</p></section>;
};

export const ApplicationsManagementPage: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [skip, setSkip] = useState(0);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"NEWEST" | "OLDEST">("NEWEST");
  const [selectedApplication, setSelectedApplication] = useState<CandidateApplication | null>(null);

  useEffect(() => { setSkip(0); }, [jobId, statusFilter]);
  const summaryQuery = useQuery({ queryKey: ["applications-summary", jobId], queryFn: () => recruiterApi.getApplications(jobId!, { limit: 100, skip: 0 }), enabled: Boolean(jobId) });
  const tableQuery = useQuery({ queryKey: ["applications-management", jobId, statusFilter, skip, PAGE_SIZE], queryFn: () => recruiterApi.getApplications(jobId!, { limit: PAGE_SIZE, skip, status: statusFilter === "ALL" ? undefined : statusFilter }), enabled: Boolean(jobId) });
  const jobQuery = useQuery({ queryKey: ["job-detail", jobId], queryFn: () => recruiterApi.getJob(jobId!), enabled: Boolean(jobId), retry: false });
  const detailQuery = useQuery({ queryKey: ["application-detail", jobId, selectedApplication?.application_id], queryFn: () => recruiterApi.getApplication(jobId!, selectedApplication!.application_id), enabled: Boolean(jobId && selectedApplication), retry: false });
  const resumeQuery = useQuery({ queryKey: ["application-resume-url", jobId, selectedApplication?.application_id], queryFn: () => recruiterApi.getResumeDownloadUrl(jobId!, selectedApplication!.application_id), enabled: false, retry: false });
  const archiveMutation = useMutation({
    mutationFn: (applicationId: string) => recruiterApi.archiveApplication(jobId!, applicationId),
    onSuccess: () => {
      toast({ title: "Application archived", description: "The application remains preserved in the job’s audit history.", variant: "success" });
      setSelectedApplication(null);
      queryClient.invalidateQueries({ queryKey: ["applications-management", jobId] });
      queryClient.invalidateQueries({ queryKey: ["applications-summary", jobId] });
      queryClient.invalidateQueries({ queryKey: ["job-applications", jobId] });
    },
    onError: (error: Error) => toast({ title: "Unable to archive application", description: error.message || "Please try again.", variant: "destructive" }),
  });

  const summary = summaryQuery.data;
  const tablePage = tableQuery.data;
  const metrics = getApplicationMetrics(summary?.applications ?? [], summary?.total);
  const visibleApplications = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase();
    const filtered = (tablePage?.applications ?? []).filter((application) => !normalized || application.candidate_name.toLocaleLowerCase().includes(normalized));
    return [...filtered].sort((left, right) => {
      const leftDate = left.created_at ? Date.parse(left.created_at) : 0;
      const rightDate = right.created_at ? Date.parse(right.created_at) : 0;
      return sort === "OLDEST" ? leftDate - rightDate : rightDate - leftDate;
    });
  }, [search, sort, tablePage?.applications]);
  const pageTotal = tablePage?.total ?? 0;
  const start = pageTotal ? skip + 1 : 0;
  const end = Math.min(skip + (tablePage?.applications.length ?? 0), pageTotal);

  const refresh = () => { void summaryQuery.refetch(); void tableQuery.refetch(); };
  const openResume = async () => {
    const result = await resumeQuery.refetch();
    if (result.data?.download_url) window.open(result.data.download_url, "_blank", "noopener,noreferrer");
    else toast({ title: "Resume unavailable", description: "A secure resume link could not be created for this application.", variant: "destructive" });
  };
  const selectedDetail = detailQuery.data ?? selectedApplication;
  const resumeAvailable = Boolean(selectedDetail?.current_resume_version || selectedDetail?.resume_versions?.length);

  if (summaryQuery.isLoading || tableQuery.isLoading) return <div className="flex min-h-[55vh] items-center justify-center"><LoadingSpinner size="lg" text="Loading applications…" /></div>;
  if (summaryQuery.isError || tableQuery.isError) return <EmptyState title="Unable to load applications" description="We could not retrieve applications for this job." actionLabel="Retry" onAction={refresh} />;

  return <div className="space-y-6">
    <header className="border-b border-slate-200 pb-5"><h1 className="text-3xl font-semibold tracking-tight text-slate-900">Applications</h1><p className="mt-1 text-sm text-slate-500">Manage applicants and monitor resume processing.</p></header>
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Application metrics"><MetricCard label="Total applications" value={metrics.total ?? "—"} detail={metrics.total === undefined ? "Unable to load" : "All received applications"} tone="indigo" /><MetricCard label="Ready for screening" value={metrics.ready ?? "—"} detail={metrics.ready === undefined ? "Complete count unavailable" : "Resume indexed"} tone="green" /><MetricCard label="Processing" value={metrics.processing ?? "—"} detail={metrics.processing === undefined ? "Complete count unavailable" : "Extraction or indexing in progress"} tone="blue" /><MetricCard label="Processing failed" value={metrics.failed ?? "—"} detail={metrics.failed === undefined ? "Complete count unavailable" : "Requires processing follow-up"} tone="rose" /></section>

    <section className="rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between"><div className="relative w-full lg:max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" /><Input value={search} onChange={(event) => setSearch(event.target.value)} className="h-10 pl-9" placeholder="Search applicants…" aria-label="Search applicants on this page" /></div><div className="flex flex-wrap items-center gap-2"><label className="sr-only" htmlFor="application-status">Processing status</label><select id="application-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)} className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"><option value="ALL">All statuses</option><option value="PENDING_UPLOAD">Pending upload</option><option value="UPLOADED">Uploaded</option><option value="PROCESSING">Processing</option><option value="INDEXED">Ready / indexed</option><option value="FAILED">Failed</option><option value="ARCHIVED">Archived</option></select><label className="sr-only" htmlFor="application-sort">Sort applications</label><select id="application-sort" value={sort} onChange={(event) => setSort(event.target.value as "NEWEST" | "OLDEST")} className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"><option value="NEWEST">Newest first</option><option value="OLDEST">Oldest first</option></select><Button variant="outline" size="sm" onClick={refresh} disabled={summaryQuery.isFetching || tableQuery.isFetching}><RefreshCw className={`mr-1.5 h-4 w-4 ${summaryQuery.isFetching || tableQuery.isFetching ? "animate-spin" : ""}`} />Refresh</Button></div></div>
      {pageTotal === 0 ? <EmptyState icon={FileText} title="No applications received" description="Use the shared job header to copy the public application link when this job is ready to accept candidates." />
        : visibleApplications.length === 0 ? <EmptyState icon={Search} title="No matching applicants on this page" description="Search applies to the currently loaded application page. Try another name or clear the search." actionLabel="Clear search" onAction={() => setSearch("")} />
          : <><Table><TableHeader><TableRow><TableHead>Candidate</TableHead><TableHead>Submitted</TableHead><TableHead>Resume document</TableHead><TableHead>Processing status</TableHead><TableHead>Final decision</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader><TableBody>{visibleApplications.map((application) => { const state = getProcessingState(application); const hasResume = Boolean(application.current_resume_version || application.resume_versions?.length); return <TableRow key={application.application_id}><TableCell><button type="button" onClick={() => setSelectedApplication(application)} className="flex items-center gap-3 text-left"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700">{getInitials(application.candidate_name)}</span><span className="min-w-0"><span className="block max-w-48 truncate font-medium text-slate-900">{application.candidate_name}</span><span className="mt-0.5 block text-xs text-slate-500">Application</span></span></button></TableCell><TableCell className="whitespace-nowrap text-sm text-slate-600">{application.created_at ? formatDate(application.created_at) : "Not provided"}</TableCell><TableCell>{hasResume ? <button type="button" onClick={() => setSelectedApplication(application)} className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-700"><FileText className="h-4 w-4" />View PDF</button> : <span className="text-xs text-slate-500">Not uploaded</span>}</TableCell><TableCell>{processingBadge(state)}</TableCell><TableCell>{decisionBadge(application.decision)}</TableCell><TableCell className="text-right"><Button variant="ghost" size="sm" onClick={() => setSelectedApplication(application)}>Details <ArrowRight className="ml-1 h-3.5 w-3.5" /></Button></TableCell></TableRow>; })}</TableBody></Table><div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between"><span>Showing {start}–{end} of {pageTotal} applications{search ? "; search applies to this page" : ""}.</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={skip === 0} onClick={() => setSkip((current) => Math.max(0, current - PAGE_SIZE))}><ChevronLeft className="mr-1 h-3.5 w-3.5" />Previous</Button><Button size="sm" variant="outline" disabled={skip + PAGE_SIZE >= pageTotal} onClick={() => setSkip((current) => current + PAGE_SIZE)}>Next <ChevronRight className="ml-1 h-3.5 w-3.5" /></Button></div></div></>}
    </section>

    <Dialog open={Boolean(selectedApplication)} onOpenChange={(open) => { if (!open) setSelectedApplication(null); }}><DialogContent className="max-w-xl sm:ml-auto sm:h-full sm:max-h-none sm:rounded-r-none sm:rounded-l-2xl"><div className="flex items-start justify-between border-b border-slate-200 pb-4"><div><p className="text-sm text-slate-500">Application details</p><div className="mt-3 flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-full bg-indigo-50 text-sm font-semibold text-indigo-700">{selectedApplication && getInitials(selectedApplication.candidate_name)}</span><div><h2 className="text-xl font-semibold text-slate-900">{selectedApplication?.candidate_name}</h2><p className="mt-0.5 text-sm text-slate-500">{jobQuery.data?.title || "Job application"}</p></div></div></div><Button type="button" variant="ghost" size="icon" onClick={() => setSelectedApplication(null)} aria-label="Close application details"><X className="h-5 w-5" /></Button></div>{detailQuery.isLoading ? <div className="flex min-h-80 items-center justify-center"><LoadingSpinner text="Loading application details…" /></div> : detailQuery.isError ? <div className="py-10"><EmptyState title="Application details unavailable" description="This application may no longer be available to your organization." actionLabel="Close" onAction={() => setSelectedApplication(null)} /></div> : selectedDetail && <div className="space-y-6 py-5"><dl className="divide-y divide-slate-100 text-sm"><div className="flex justify-between gap-4 py-2"><dt className="text-slate-500">Submitted</dt><dd className="text-right text-slate-700">{selectedDetail.created_at ? formatDate(selectedDetail.created_at) : "Not provided"}</dd></div><div className="flex justify-between gap-4 py-2"><dt className="text-slate-500">Processing status</dt><dd>{processingBadge(getProcessingState(selectedDetail))}</dd></div><div className="flex justify-between gap-4 py-2"><dt className="text-slate-500">Final decision</dt><dd>{decisionBadge(selectedDetail.decision)}</dd></div></dl><section><h3 className="text-sm font-semibold text-slate-900">Resume document</h3>{resumeAvailable ? <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-3"><span className="flex min-w-0 items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-md bg-rose-50 text-xs font-semibold text-rose-600">PDF</span><span><span className="block text-sm font-medium text-slate-800">Resume version {selectedDetail.current_resume_version ?? "available"}</span><span className="block text-xs text-slate-500">Authorized access expires after a short time.</span></span></span><Button size="sm" variant="ghost" onClick={() => void openResume()} disabled={resumeQuery.isFetching}>{resumeQuery.isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Download className="mr-1.5 h-4 w-4" />View PDF</>}</Button></div> : <p className="mt-2 text-sm text-slate-500">A resume has not been uploaded for this application.</p>}</section>{selectedDetail.resume_versions && selectedDetail.resume_versions.length > 1 && <section><h3 className="text-sm font-semibold text-slate-900">Resume history</h3><ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 px-3">{selectedDetail.resume_versions.map((version) => <li key={`${version.version}-${version.uploaded_at}`} className="flex items-center justify-between py-2 text-sm"><span>Version {version.version}</span><span className="text-xs text-slate-500">{version.uploaded_at ? formatDate(version.uploaded_at) : "Date not provided"}</span></li>)}</ul></section>}<section><h3 className="text-sm font-semibold text-slate-900">Resume processing</h3><div className="mt-3 space-y-2 text-sm"><p className="flex items-center justify-between"><span className="text-slate-600">Application</span><span className="font-medium text-slate-700">{presentStatus(selectedDetail.status).label}</span></p>{selectedDetail.phase1_status && <p className="flex items-center justify-between"><span className="text-slate-600">Text extraction</span><span className="font-medium text-slate-700">{presentStatus(selectedDetail.phase1_status).label}</span></p>}{selectedDetail.phase2_status && <p className="flex items-center justify-between"><span className="text-slate-600">Resume indexing</span><span className="font-medium text-slate-700">{presentStatus(selectedDetail.phase2_status).label}</span></p>}{getProcessingState(selectedDetail) === "FAILED" && <p className="rounded-md bg-rose-50 p-3 text-xs leading-5 text-rose-800">Resume processing did not complete. No internal processing details are exposed here.</p>}</div></section><div className="flex flex-col gap-2 border-t border-slate-100 pt-5"><Button onClick={() => navigate(`/recruiter/jobs/${jobId}/candidates/${selectedDetail.application_id}`)}>Open screening report <ArrowRight className="ml-1.5 h-4 w-4" /></Button>{getProcessingState(selectedDetail) !== "ARCHIVED" && <Button variant="outline" className="text-rose-700 hover:bg-rose-50 hover:text-rose-800" onClick={() => { if (window.confirm(`Archive ${selectedDetail.candidate_name}'s application? This preserves its audit history.`)) archiveMutation.mutate(selectedDetail.application_id); }} disabled={archiveMutation.isPending}><Archive className="mr-1.5 h-4 w-4" />{archiveMutation.isPending ? "Archiving…" : "Archive application"}</Button>}</div></div>}</DialogContent></Dialog>
  </div>;
};
