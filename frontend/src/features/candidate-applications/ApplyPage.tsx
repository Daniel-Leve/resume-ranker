import React, { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, FileText, Loader2, Upload, X } from "lucide-react";
import { marketplaceApi } from "../../lib/api";
import type { ApplicationCreated } from "../../types";
import { Button } from "../../components/ui/button";
import { EmptyState } from "../../components/shared/EmptyState";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { useToast } from "../../components/ui/toast";
import { useAuth } from "../auth/AuthContext";
import { formatFileSize, isJobAcceptingApplications, isPdfFile } from "./applicationSubmissionData";

type SubmissionStep = "idle" | "creating" | "uploading" | "upload_failed" | "success";

export const ApplyPage: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { candidateUser } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [candidateName, setCandidateName] = useState(candidateUser?.name || "");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [step, setStep] = useState<SubmissionStep>("idle");
  const [createdApplication, setCreatedApplication] = useState<ApplicationCreated | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const jobQuery = useQuery({ queryKey: ["public-job", jobId], queryFn: () => marketplaceApi.getPublicJob(jobId!), enabled: Boolean(jobId) });
  const job = jobQuery.data;
  const acceptingApplications = isJobAcceptingApplications(job?.status);
  const isSubmitting = step === "creating" || step === "uploading";

  const selectFile = (nextFile?: File) => {
    if (!nextFile) return;
    if (!isPdfFile(nextFile)) {
      setFile(null);
      setFileError("Choose a PDF resume to continue.");
      return;
    }
    setFile(nextFile);
    setFileError(null);
  };

  const handleDrop = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    if (!isSubmitting) selectFile(event.dataTransfer.files.item(0) || undefined);
  };

  const uploadResume = async (application: ApplicationCreated, resume: File) => {
    setStep("uploading");
    setUploadError(null);
    try {
      await marketplaceApi.uploadPdfToS3(application.upload_url, resume);
      setStep("success");
      toast({ title: "Application submitted", description: "Your application record was created and your PDF resume was uploaded.", variant: "success" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "The PDF upload could not be completed.";
      setUploadError(message);
      setStep("upload_failed");
      toast({ title: "Resume upload failed", description: "Your application record was preserved. You can retry this upload while its secure link remains valid.", variant: "destructive" });
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!candidateName.trim()) return toast({ title: "Name required", description: "Enter your name to submit this application.", variant: "destructive" });
    if (!file) return setFileError("Choose a PDF resume to continue.");
    if (!jobId || !acceptingApplications || isSubmitting) return;

    if (createdApplication) return void uploadResume(createdApplication, file);
    setStep("creating");
    try {
      const application = await marketplaceApi.submitApplication(jobId, { candidate_name: candidateName.trim() });
      setCreatedApplication(application);
      await uploadResume(application, file);
    } catch (error) {
      setStep("idle");
      toast({ title: "Application could not be created", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
    }
  };

  if (jobQuery.isLoading) return <div className="flex min-h-[55vh] items-center justify-center"><LoadingSpinner size="lg" text="Loading application details…" /></div>;
  if (jobQuery.isError || !job) return <EmptyState title="Position unavailable" description="This job posting could not be retrieved." actionLabel="Back to job openings" onAction={() => navigate("/jobs")} />;
  if (step === "success") return <SubmissionSuccess jobTitle={job.title} onApplications={() => navigate("/candidate/dashboard")} onBrowse={() => navigate("/jobs")} />;

  return <div className="mx-auto max-w-[920px] space-y-5 pb-5">
    <Link to={`/jobs/${job.job_id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-indigo-700"><ArrowLeft className="h-4 w-4" />Back to job details</Link>
    <header><h1 className="text-3xl font-semibold tracking-tight text-slate-900">Submit your application</h1><p className="mt-1 text-sm text-slate-500">You’re applying for <span className="font-medium text-slate-700">{job.title}</span>.</p></header>

    {!acceptingApplications ? <section className="rounded-xl border border-amber-200 bg-amber-50 p-5"><h2 className="text-base font-semibold text-amber-950">This job is no longer accepting applications</h2><p className="mt-1 text-sm text-amber-900">No application was created. Browse other open positions to find another opportunity.</p><Button className="mt-4" variant="outline" onClick={() => navigate("/jobs")}>Browse job openings</Button></section>
      : <form onSubmit={submit} className="rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="border-b border-slate-100 p-5 sm:p-7"><h2 className="text-lg font-semibold text-slate-900">Applicant information</h2><p className="mt-1 text-sm text-slate-500">Your candidate account is used to keep this application private.</p></div>
        <div className="space-y-7 p-5 sm:p-7">
          <div className="max-w-md space-y-2"><Label htmlFor="candidate-name" className="text-sm font-medium text-slate-700">Full name <span className="text-rose-600">*</span></Label><Input id="candidate-name" value={candidateName} onChange={(event) => setCandidateName(event.target.value)} disabled={isSubmitting || Boolean(createdApplication)} required autoComplete="name" /></div>
          <div className="border-t border-slate-100 pt-6"><Label htmlFor="resume-file" className="text-base font-semibold text-slate-900">Upload your resume <span className="text-rose-600">*</span></Label><p className="mt-1 text-sm text-slate-500">Select one PDF resume for this application.</p>
            <label htmlFor="resume-file" onDragOver={(event) => event.preventDefault()} onDrop={handleDrop} className={`mt-4 flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-7 text-center transition-colors ${file ? "border-emerald-300 bg-emerald-50/50" : "border-indigo-200 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50/30"} ${isSubmitting || Boolean(createdApplication) ? "cursor-not-allowed opacity-70" : ""}`}>
              <input ref={inputRef} id="resume-file" type="file" accept="application/pdf,.pdf" className="sr-only" disabled={isSubmitting || Boolean(createdApplication)} onChange={(event) => selectFile(event.target.files?.item(0) || undefined)} />
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-white text-indigo-600 shadow-sm"><Upload className="h-5 w-5" /></span><span className="mt-3 text-sm font-semibold text-slate-900">Drag and drop your resume here</span><span className="mt-1 text-sm text-indigo-700">or browse files</span><span className="mt-1 text-xs text-slate-500">PDF documents only</span>
            </label>
            {fileError && <p className="mt-2 flex items-center gap-1.5 text-sm text-rose-700"><AlertCircle className="h-4 w-4" />{fileError}</p>}
            {file && <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3"><span className="flex min-w-0 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-rose-50 text-xs font-semibold text-rose-600">PDF</span><span className="min-w-0"><span className="block truncate text-sm font-medium text-slate-800">{file.name}</span><span className="block text-xs text-slate-500">{formatFileSize(file.size)} · Ready to submit</span></span></span>{!createdApplication && <Button type="button" variant="ghost" size="sm" onClick={() => { setFile(null); setFileError(null); if (inputRef.current) inputRef.current.value = ""; }} disabled={isSubmitting}>Remove <X className="ml-1 h-3.5 w-3.5" /></Button>}</div>}
          </div>
          {step === "upload_failed" && <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><p className="font-semibold">Your application was created, but the resume upload did not finish.</p><p className="mt-1">{uploadError || "Retry the upload using the secure link while it remains valid."} Retrying uses the same application record and does not create a duplicate.</p></div>}
          <p className="rounded-lg bg-slate-50 p-4 text-sm leading-6 text-slate-600">Your resume will be used to assess your application against this role. Recruiters make final selection decisions.</p>
        </div>
        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50/50 p-5 sm:flex-row sm:justify-end"><Button type="button" variant="outline" disabled={isSubmitting} onClick={() => navigate(`/jobs/${job.job_id}`)}>Cancel</Button><Button type="submit" disabled={isSubmitting || !file || !candidateName.trim()}>{isSubmitting ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" />{step === "creating" ? "Creating application…" : "Uploading resume…"}</> : step === "upload_failed" ? <>Retry upload <Upload className="ml-1.5 h-4 w-4" /></> : <>Submit application <ArrowRight className="ml-1.5 h-4 w-4" /></>}</Button></div>
      </form>}
  </div>;
};

function SubmissionSuccess({ jobTitle, onApplications, onBrowse }: { jobTitle: string; onApplications: () => void; onBrowse: () => void }) {
  return <div className="mx-auto max-w-2xl py-6"><section className="overflow-hidden rounded-xl border border-emerald-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><div className="h-1.5 bg-emerald-500" /><div className="p-6 sm:p-8"><span className="grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-600"><CheckCircle2 className="h-7 w-7" /></span><h1 className="mt-5 text-2xl font-semibold tracking-tight text-slate-900">Application submitted successfully</h1><p className="mt-1 text-sm text-slate-500">{jobTitle}</p><div className="mt-7 space-y-5 border-y border-slate-100 py-6"><Milestone complete title="Application received" description="Your application record has been created." /><Milestone complete title="Resume uploaded" description="Your PDF resume was uploaded successfully." /><Milestone title="Resume processing" description="Your resume can now be prepared for screening." /><Milestone title="Recruitment assessment" description="Check My applications for any available updates." /></div><div className="mt-6 flex flex-col gap-3 sm:flex-row"><Button className="flex-1" onClick={onApplications}>Go to my applications <ArrowRight className="ml-1.5 h-4 w-4" /></Button><Button variant="outline" className="flex-1" onClick={onBrowse}>Browse more jobs</Button></div></div></section></div>;
}

function Milestone({ complete = false, title, description }: { complete?: boolean; title: string; description: string }) {
  return <div className="flex gap-3"><span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${complete ? "bg-emerald-500 text-white" : "border-2 border-slate-300 bg-white"}`}>{complete && <CheckCircle2 className="h-3.5 w-3.5" />}</span><div><p className="text-sm font-semibold text-slate-800">{title}</p><p className="mt-0.5 text-sm text-slate-500">{description}</p></div></div>;
}
