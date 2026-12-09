import React, { useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Bold, Eye, Heading2, Italic, List, ListOrdered, PenLine, Sparkles } from "lucide-react";
import { recruiterApi } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { useToast } from "../../components/ui/toast";
import { applyMarkdownFormat, type MarkdownFormat } from "./jobDescriptionEditor";

type EditorTab = "write" | "preview";

export const NewJobPage: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const [title, setTitle] = useState("");
  const [shortlistInput, setShortlistInput] = useState("5");
  const [description, setDescription] = useState("");
  const [editorTab, setEditorTab] = useState<EditorTab>("write");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<{ title?: string; description?: string; shortlist?: string }>({});

  const hasUnsavedChanges = Boolean(title.trim() || description.trim() || shortlistInput !== "5");
  const discardAndLeave = () => {
    if (!hasUnsavedChanges || window.confirm("Discard the unsaved job opening details?")) navigate("/recruiter/jobs");
  };

  const applyFormatting = (format: MarkdownFormat) => {
    const textarea = descriptionRef.current;
    if (!textarea || isSubmitting) return;
    const edit = applyMarkdownFormat(description, textarea.selectionStart, textarea.selectionEnd, format);
    setDescription(edit.value);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(edit.selectionStart, edit.selectionEnd);
    });
  };

  const validate = () => {
    const parsedShortlist = Number(shortlistInput);
    const nextErrors = {
      title: title.trim() ? undefined : "Enter a job title.",
      description: description.trim() ? undefined : "Enter a job description.",
      shortlist: Number.isInteger(parsedShortlist) && parsedShortlist > 0 ? undefined : "Target shortlist must be a positive whole number.",
    };
    setErrors(nextErrors);
    return { valid: !nextErrors.title && !nextErrors.description && !nextErrors.shortlist, shortlistCount: parsedShortlist };
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const validation = validate();
    if (!validation.valid) {
      toast({ title: "Check the required fields", description: "Provide a title, description, and valid target shortlist before creating the job.", variant: "destructive" });
      return;
    }

    try {
      setIsSubmitting(true);
      const created = await recruiterApi.createJob({ title: title.trim(), description: description.trim(), shortlisted_count: validation.shortlistCount });
      toast({ title: "Job opening created", description: "You can now review and approve an evaluation rubric when you are ready.", variant: "success" });
      navigate(`/recruiter/jobs/${created.job_id}`);
    } catch (error: any) {
      toast({ title: "Unable to create job", description: error.message || "Your entered details have been kept. Please try again.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const toolbar = [
    { format: "bold" as const, label: "Bold", icon: Bold },
    { format: "italic" as const, label: "Italic", icon: Italic },
    { format: "heading" as const, label: "Heading", icon: Heading2 },
    { format: "bulletList" as const, label: "Bullet list", icon: List },
    { format: "numberedList" as const, label: "Numbered list", icon: ListOrdered },
  ];

  return <form className="workspace-page space-y-6 lg:space-y-7" onSubmit={handleSubmit}>
    <header className="border-b border-slate-200 pb-6">
      <Button type="button" variant="ghost" size="sm" onClick={discardAndLeave} className="-ml-2 text-slate-600 hover:text-slate-900"><ArrowLeft className="mr-1.5 h-4 w-4" />Back to job openings</Button>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-[32px]">Create a job opening</h1>
      <p className="mt-1 text-sm text-slate-500">Define the role and configure your AI screening requirements.</p>
    </header>

    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.85fr)_minmax(290px,0.85fr)]">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
        <div><h2 className="text-lg font-semibold text-slate-900">Job details</h2><p className="mt-1 text-sm text-slate-500">Information visible to prospective applicants.</p></div>
        <div className="mt-6 space-y-6">
          <div>
            <Label htmlFor="job-title" className="normal-case tracking-normal text-sm font-medium text-slate-700">Job title <span className="text-rose-600">*</span></Label>
            <Input id="job-title" value={title} onChange={(event) => { setTitle(event.target.value); setErrors((current) => ({ ...current, title: undefined })); }} disabled={isSubmitting} placeholder="e.g. Cloud Engineer" className={`mt-2 h-11 ${errors.title ? "border-rose-400 focus-visible:ring-rose-500" : ""}`} aria-invalid={Boolean(errors.title)} aria-describedby={errors.title ? "job-title-error" : undefined} />
            {errors.title && <p id="job-title-error" className="mt-1.5 text-xs text-rose-700">{errors.title}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between gap-3"><Label htmlFor="job-description" className="normal-case tracking-normal text-sm font-medium text-slate-700">Job description <span className="text-rose-600">*</span></Label><span className="text-xs text-slate-400">Markdown supported</span></div>
            <div className={`mt-2 overflow-hidden rounded-xl border bg-white ${errors.description ? "border-rose-400" : "border-slate-200"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-2 py-1.5">
                <div className="flex items-center gap-0.5" role="toolbar" aria-label="Job description formatting">
                  {toolbar.map(({ format, label, icon: Icon }) => <Button key={format} type="button" variant="ghost" size="icon" title={label} aria-label={label} disabled={isSubmitting || editorTab === "preview"} onClick={() => applyFormatting(format)} className="h-8 w-8 text-slate-600 hover:text-indigo-700"><Icon className="h-4 w-4" /></Button>)}
                </div>
                <div className="flex rounded-md bg-slate-100 p-0.5" role="tablist" aria-label="Description mode"><button type="button" role="tab" aria-selected={editorTab === "write"} onClick={() => setEditorTab("write")} className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${editorTab === "write" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500"}`}><PenLine className="h-3.5 w-3.5" />Write</button><button type="button" role="tab" aria-selected={editorTab === "preview"} onClick={() => setEditorTab("preview")} className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${editorTab === "preview" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500"}`}><Eye className="h-3.5 w-3.5" />Preview</button></div>
              </div>
              {editorTab === "write" ? <Textarea ref={descriptionRef} id="job-description" value={description} onChange={(event) => { setDescription(event.target.value); setErrors((current) => ({ ...current, description: undefined })); }} disabled={isSubmitting} placeholder={"Start with a role overview, then include responsibilities, mandatory qualifications, and preferred qualifications."} className="min-h-[290px] resize-y rounded-none border-0 focus-visible:ring-0" aria-invalid={Boolean(errors.description)} aria-describedby={errors.description ? "job-description-error" : undefined} />
                : <div className="min-h-[290px] px-4 py-4 text-sm leading-7 text-slate-700"><ReactMarkdown components={{ h1: ({ children }) => <h1 className="mb-3 text-xl font-semibold text-slate-900">{children}</h1>, h2: ({ children }) => <h2 className="mb-2 mt-5 text-base font-semibold text-slate-900">{children}</h2>, p: ({ children }) => <p className="mb-3">{children}</p>, ul: ({ children }) => <ul className="mb-3 list-disc space-y-1 pl-5">{children}</ul>, ol: ({ children }) => <ol className="mb-3 list-decimal space-y-1 pl-5">{children}</ol> }}>{description || "Nothing to preview yet. Start writing the job description."}</ReactMarkdown></div>}
            </div>
            {errors.description && <p id="job-description-error" className="mt-1.5 text-xs text-rose-700">{errors.description}</p>}
            <p className="mt-2 text-xs text-slate-500">Include a role overview, responsibilities, mandatory qualifications, and preferred qualifications to support a useful rubric.</p>
          </div>
        </div>
      </section>

      <aside className="space-y-5">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-50 text-indigo-600"><Sparkles className="h-4 w-4" aria-hidden="true" /></span><h2 className="text-base font-semibold text-slate-900">Screening settings</h2></div><div className="mt-5"><Label htmlFor="target-shortlist" className="normal-case tracking-normal text-sm font-medium text-slate-700">Target shortlist <span className="text-rose-600">*</span></Label><div className="relative mt-2"><Input id="target-shortlist" type="number" inputMode="numeric" min={1} step={1} value={shortlistInput} onChange={(event) => { setShortlistInput(event.target.value); setErrors((current) => ({ ...current, shortlist: undefined })); }} disabled={isSubmitting} className={`h-11 pr-24 ${errors.shortlist ? "border-rose-400 focus-visible:ring-rose-500" : ""}`} aria-invalid={Boolean(errors.shortlist)} aria-describedby={errors.shortlist ? "target-shortlist-error" : undefined} /><span className="pointer-events-none absolute right-3 top-3 text-xs text-slate-500">candidates</span></div>{errors.shortlist && <p id="target-shortlist-error" className="mt-1.5 text-xs text-rose-700">{errors.shortlist}</p>}<p className="mt-2 text-xs leading-5 text-slate-500">Desired number of candidates to prioritize during screening.</p></div><p className="mt-4 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-600">The final shortlist may be smaller depending on the assessment results and recruiter decisions.</p></section>
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"><h2 className="text-base font-semibold text-slate-900">What happens next?</h2><ol className="mt-5 space-y-4">{[["1", "Create the job opening", "Start accepting applications."], ["2", "Prepare the evaluation rubric", "Generate, review, and approve it when ready."], ["3", "Initiate screening", "Assess applications after resumes are processed."]].map(([step, heading, copy]) => <li key={step} className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700">{step}</span><span><span className="block text-sm font-medium text-slate-800">{heading}</span><span className="mt-0.5 block text-xs leading-5 text-slate-500">{copy}</span></span></li>)}</ol></section>
      </aside>
    </div>

    <footer className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between sm:px-6"><div><p className="text-sm font-medium text-slate-700">Ready to create your opening?</p><p className="mt-1 text-xs text-slate-500">You can manage the job from its workspace after it is created.</p></div><div className="flex items-center justify-end gap-3"><Button type="button" variant="outline" disabled={isSubmitting} onClick={discardAndLeave}>Cancel</Button><Button type="submit" disabled={isSubmitting}>{isSubmitting ? <><LoadingSpinner size="sm" className="mr-2 text-white" />Creating job…</> : <>Create job <ArrowRight className="ml-1.5 h-4 w-4" /></>}</Button></div></footer>
  </form>;
};
