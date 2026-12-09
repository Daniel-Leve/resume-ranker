import React, { useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { AlertCircle, ChevronRight, FileText, ListPlus, RefreshCw, Scale, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { getRecruiterTenantId, recruiterApi, type ApiError } from "../../lib/api";
import type { Criterion } from "../../types";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Textarea } from "../../components/ui/textarea";
import { EmptyState } from "../../components/shared/EmptyState";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { useToast } from "../../components/ui/toast";
import { formatDate } from "../../lib/utils";
import { criterionId, isMustHave, nextCriterionId, validateDraftCriteria, weightSummary } from "./rubricData";

// Input values are deliberately emitted as canonical decimal strings, so a
// stored weight such as 0.20 is shown as "20", never "020".
const displayWeight = (weight: number) => String(Math.round(weight * 100));
const toBackendCriteria = (criteria: Criterion[]) => criteria.map((criterion) => ({
  id: criterionId(criterion),
  description: criterion.description,
  type: criterion.type === "must" ? "must" : "nice",
  weight: criterion.weight,
  how_to_verify: criterion.how_to_verify || criterion.verification_guidance || "",
}));

export const RubricStudio: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [draftCriteria, setDraftCriteria] = useState<Criterion[]>([]);
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const rubricQuery = useQuery({ queryKey: ["rubric", jobId], queryFn: () => recruiterApi.getRubric(jobId!), enabled: Boolean(jobId), retry: false });
  const jobQuery = useQuery({ queryKey: ["job-detail", jobId], queryFn: () => recruiterApi.getJob(jobId!), enabled: Boolean(jobId) });
  const profileQuery = useQuery({ queryKey: ["recruiter-profile"], queryFn: recruiterApi.getProfile, retry: false });
  const tenantQuery = useQuery({ queryKey: ["current-recruiter-tenant"], queryFn: getRecruiterTenantId, retry: false });
  const rubric = rubricQuery.data;
  const rubricErrorStatus = (rubricQuery.error as ApiError | null)?.status;
  const rubricMissing = rubricQuery.isError && rubricErrorStatus === 404;
  const job = jobQuery.data;
  const isAdmin = profileQuery.data?.tenants.some((tenant) => tenant.tenant_id === tenantQuery.data && tenant.role === "ADMIN") ?? false;
  const isDraft = rubric?.status === "DRAFT";
  const isApproved = rubric?.status === "APPROVED";

  useEffect(() => {
    if (rubric?.status === "DRAFT") setDraftCriteria(rubric.criteria.map((criterion) => ({ ...criterion, id: criterionId(criterion), type: isMustHave(criterion) ? "must" : "nice", how_to_verify: criterion.how_to_verify || criterion.verification_guidance || "" })));
  }, [rubric?.status, rubric?.version]);

  const criteria = isDraft ? draftCriteria : rubric?.criteria ?? [];
  const weights = useMemo(() => weightSummary(criteria), [criteria]);
  const draftError = isDraft ? validateDraftCriteria(draftCriteria) : undefined;
  const weightTotalPercent = Math.round(weights.total * 100);
  const balanced = Math.abs(weights.total - 1) <= 0.01;

  const invalidateRubric = () => {
    queryClient.invalidateQueries({ queryKey: ["rubric", jobId] });
    queryClient.invalidateQueries({ queryKey: ["job-detail", jobId] });
    queryClient.invalidateQueries({ queryKey: ["recruiter-jobs"] });
  };
  const generateMutation = useMutation({
    mutationFn: () => recruiterApi.generateRubric(jobId!),
    onSuccess: () => { toast({ title: "Draft rubric generated", description: "Review the proposed criteria before approval.", variant: "success" }); invalidateRubric(); },
    onError: (error: Error) => toast({ title: "Unable to generate rubric", description: error.message || "No draft was created. Please try again.", variant: "destructive" }),
  });
  const approveMutation = useMutation({
    mutationFn: () => recruiterApi.approveRubric(jobId!, toBackendCriteria(draftCriteria)),
    onSuccess: () => { toast({ title: "Rubric approved", description: "This version is now read-only and available for assessment.", variant: "success" }); setApprovalOpen(false); invalidateRubric(); },
    onError: (error: Error) => toast({ title: "Unable to approve rubric", description: error.message || "Your local draft edits are still available. Please review and try again.", variant: "destructive" }),
  });

  const updateCriterion = (index: number, patch: Partial<Criterion>) => setDraftCriteria((current) => current.map((criterion, criterionIndex) => criterionIndex === index ? { ...criterion, ...patch } : criterion));
  const addCriterion = () => setDraftCriteria((current) => [...current, { id: nextCriterionId(current), description: "", type: "nice", weight: 0, how_to_verify: "" }]);
  const removeCriterion = (index: number) => setDraftCriteria((current) => current.filter((_, criterionIndex) => criterionIndex !== index));
  const regenerate = () => {
    const description = isApproved ? "This creates a new draft version from the job description. The approved version remains associated with prior screening runs." : "This replaces the current draft with a newly generated proposal from the job description.";
    if (window.confirm(`${description}\n\nContinue?`)) generateMutation.mutate();
  };

  if (rubricQuery.isLoading || jobQuery.isLoading) return <div className="flex min-h-[55vh] items-center justify-center"><LoadingSpinner size="lg" text="Loading rubric studio…" /></div>;
  if (jobQuery.isError || !job) return <EmptyState title="Unable to load this job" description="The job may be unavailable to your organization." />;
  if (rubricQuery.isError && !rubric && !rubricMissing) return <EmptyState icon={AlertCircle} title="Unable to load the evaluation rubric" description="The rubric could not be retrieved. Your job and existing criteria have not been changed." actionLabel="Try again" onAction={() => void rubricQuery.refetch()} />;
  if (rubricMissing) return <div className="space-y-6"><header className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between"><div><h1 className="text-3xl font-semibold tracking-tight text-slate-900">Rubric Studio</h1><p className="mt-1 text-sm text-slate-500">Define how AI evaluates applicants for this role.</p></div><Button variant="outline" onClick={() => setDescriptionOpen(true)}><FileText className="mr-1.5 h-4 w-4" />View job description</Button></header><EmptyState icon={Sparkles} title="No evaluation rubric yet" description={isAdmin ? "Generate a proposed rubric from this job description, then review it before approval." : "An organization administrator can generate and approve this job’s rubric."} actionLabel={isAdmin ? "Generate rubric" : undefined} onAction={isAdmin ? () => generateMutation.mutate() : undefined} /></div>;

  return <div className="space-y-6">
    <header className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between"><div><h1 className="text-3xl font-semibold tracking-tight text-slate-900">Rubric Studio</h1><p className="mt-1 text-sm text-slate-500">Define how AI evaluates applicants for this role.</p></div><Button variant="outline" onClick={() => setDescriptionOpen(true)}><FileText className="mr-1.5 h-4 w-4" />View job description</Button></header>
    <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between sm:p-5"><div className="flex items-center gap-3"><span className={`grid h-9 w-9 place-items-center rounded-lg ${isApproved ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600"}`}>{isApproved ? <ShieldCheck className="h-4 w-4" /> : <Scale className="h-4 w-4" />}</span><div><div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold text-slate-900">{isApproved ? "Approved rubric" : "Draft rubric"} · {rubric?.version || "Version not provided"}</h2><Badge variant={isApproved ? "success" : "warning"}>{isApproved ? "Approved" : "Review required"}</Badge></div><p className="mt-1 text-xs text-slate-500">{isApproved ? (rubric?.approved_at ? `Approved ${formatDate(rubric.approved_at)}.` : "Approved rubric is read-only.") : "Review criteria and verification guidance before approval."}</p></div></div>{isAdmin && <Button variant="outline" size="sm" disabled={generateMutation.isPending} onClick={regenerate}><RefreshCw className={`mr-1.5 h-4 w-4 ${generateMutation.isPending ? "animate-spin" : ""}`} />{isApproved ? "Create new draft" : "Regenerate draft"}</Button>}</section>

    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.75fr)]"><section className="space-y-4"><div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="text-lg font-semibold text-slate-900">Evaluation criteria</h2><p className="mt-1 text-sm text-slate-500">{isApproved ? "Approved criteria are immutable." : "Draft changes are kept locally and saved when you approve this rubric."}</p></div><span className="text-sm text-slate-500">{criteria.length} {criteria.length === 1 ? "criterion" : "criteria"}</span></div>{criteria.map((criterion, index) => <article key={`${criterionId(criterion)}-${index}`} className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><div className="flex gap-3"><span className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-md bg-slate-100 text-xs font-medium text-slate-500">{criterionId(criterion).toUpperCase()}</span><div className="min-w-0 flex-1">{isDraft ? <><div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_145px_90px]"><Input value={criterion.description} onChange={(event) => updateCriterion(index, { description: event.target.value })} placeholder="Requirement description" aria-label={`Description for ${criterionId(criterion)}`} /><select value={criterion.type} onChange={(event) => updateCriterion(index, { type: event.target.value })} className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" aria-label={`Category for ${criterionId(criterion)}`}><option value="must">Must-have</option><option value="nice">Preferred</option></select><div className="relative"><Input type="number" min={0} max={100} step={1} value={displayWeight(criterion.weight)} onChange={(event) => updateCriterion(index, { weight: Number(event.target.value) / 100 })} className="pr-7" aria-label={`Weight for ${criterionId(criterion)}`} /><span className="pointer-events-none absolute right-3 top-3 text-xs text-slate-500">%</span></div></div><Textarea value={criterion.how_to_verify || criterion.verification_guidance || ""} onChange={(event) => updateCriterion(index, { how_to_verify: event.target.value })} className="mt-3 min-h-20" placeholder="Verification guidance" aria-label={`Verification guidance for ${criterionId(criterion)}`} /><div className="mt-3 flex justify-end"><Button type="button" variant="ghost" size="sm" onClick={() => removeCriterion(index)} className="text-rose-700 hover:bg-rose-50 hover:text-rose-800"><Trash2 className="mr-1.5 h-3.5 w-3.5" />Remove</Button></div></> : <><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-medium text-slate-900">{criterion.description}</h3><div className="flex items-center gap-2"><Badge variant={isMustHave(criterion) ? "danger" : "info"}>{isMustHave(criterion) ? "Must-have" : "Preferred"}</Badge><span className="rounded-md border border-slate-200 px-2 py-1 text-sm font-medium text-slate-700">{displayWeight(criterion.weight)}%</span></div></div><p className="mt-3 text-sm leading-6 text-slate-600">{criterion.how_to_verify || criterion.verification_guidance || "Verification guidance was not provided."}</p></>}</div></div></article>)}{isDraft && <Button type="button" variant="outline" className="w-full border-dashed" disabled={criteria.length >= 12} onClick={addCriterion}><ListPlus className="mr-1.5 h-4 w-4" />Add criterion</Button>}</section>
      <aside className="space-y-5"><section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><h2 className="text-base font-semibold text-slate-900">Weight distribution</h2><p className="mt-1 text-xs text-slate-500">Total current evaluation weight</p><div className="mt-4 flex items-end justify-between"><p className="text-3xl font-semibold tracking-tight text-slate-900">{weightTotalPercent}%</p><span className={`text-xs font-medium ${balanced ? "text-emerald-700" : "text-amber-700"}`}>{balanced ? "Balanced" : "Normalized on approval"}</span></div><div className="mt-4 flex h-4 overflow-hidden rounded-full bg-slate-100">{criteria.map((criterion, index) => <span key={`${criterionId(criterion)}-${index}`} className={isMustHave(criterion) ? "bg-indigo-600" : "bg-indigo-300"} style={{ width: `${Math.max(0, criterion.weight * 100)}%` }} title={`${criterionId(criterion)}: ${displayWeight(criterion.weight)}%`} />)}</div><div className="mt-4 space-y-2 text-sm"><div className="flex justify-between"><span className="flex items-center gap-2 text-slate-600"><span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />Must-have criteria</span><span className="font-medium text-slate-800">{Math.round(weights.must * 100)}%</span></div><div className="flex justify-between"><span className="flex items-center gap-2 text-slate-600"><span className="h-2.5 w-2.5 rounded-full bg-indigo-300" />Preferred criteria</span><span className="font-medium text-slate-800">{Math.round(weights.preferred * 100)}%</span></div></div>{isDraft && <p className="mt-4 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">Weights are stored as normalized values. The existing approval contract normalizes a non-zero total when needed.</p>}</section><section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><h2 className="text-base font-semibold text-slate-900">Before approval</h2><ul className="mt-3 space-y-2 text-xs leading-5 text-slate-600"><li>Must-have criteria represent required qualifications.</li><li>Preferred criteria represent additional desirable qualifications.</li><li>Assessments must be grounded in resume evidence.</li></ul>{draftError && <p className="mt-4 rounded-md bg-rose-50 p-3 text-xs leading-5 text-rose-800"><AlertCircle className="mr-1 inline h-3.5 w-3.5" />{draftError}</p>}</section>{isDraft && <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">{isAdmin ? <Button className="w-full" disabled={Boolean(draftError) || approveMutation.isPending} onClick={() => setApprovalOpen(true)}>{approveMutation.isPending ? "Approving…" : <>Approve rubric <ChevronRight className="ml-1.5 h-4 w-4" /></>}</Button> : <p className="text-sm leading-6 text-slate-600">Only an organization administrator can approve this rubric.</p>}</section>}</aside></div>
    <Dialog open={approvalOpen} onOpenChange={setApprovalOpen}><DialogContent><DialogHeader><DialogTitle>Approve this rubric?</DialogTitle><DialogDescription>Approval locks this rubric version for future assessment. Your current criterion edits and weights will be submitted with this action.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setApprovalOpen(false)} disabled={approveMutation.isPending}>Cancel</Button><Button disabled={Boolean(draftError) || approveMutation.isPending} onClick={() => approveMutation.mutate()}>{approveMutation.isPending ? "Approving…" : "Approve rubric"}</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={descriptionOpen} onOpenChange={setDescriptionOpen}><DialogContent className="max-w-3xl"><DialogHeader><DialogTitle>{job.title}</DialogTitle><DialogDescription>Original job description used to prepare this rubric.</DialogDescription></DialogHeader><div className="max-h-[60vh] overflow-y-auto pr-2 text-sm leading-7 text-slate-700"><ReactMarkdown>{job.description}</ReactMarkdown></div><DialogFooter><Button onClick={() => setDescriptionOpen(false)}>Close</Button></DialogFooter></DialogContent></Dialog>
  </div>;
};
