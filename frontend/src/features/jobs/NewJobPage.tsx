import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Sparkles, Building, ArrowRight, CheckCircle2 } from "lucide-react";
import { recruiterApi } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "../../components/ui/card";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { useToast } from "../../components/ui/toast";

export const NewJobPage: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [title, setTitle] = useState("");
  const [shortlistCount, setShortlistCount] = useState<number>(5);
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      toast({
        title: "Validation Error",
        description: "Please provide both a job title and a comprehensive job description.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsSubmitting(true);
      const created = await recruiterApi.createJob({
        title: title.trim(),
        description: description.trim(),
        shortlisted_count: shortlistCount,
      });

      toast({
        title: "Requisition Created",
        description: "Your requisition is ready. Now let's generate your AI evaluation rubric.",
        variant: "default",
      });

      // Navigate to Rubric Studio for this newly created job
      navigate(`/recruiter/jobs/${created.job_id}/rubric`);
    } catch (err: any) {
      toast({
        title: "Creation Failed",
        description: err.message || "Failed to create new job requisition.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 py-4">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => navigate("/recruiter/jobs")}
        className="text-slate-600 hover:text-slate-900 -ml-2"
      >
        <ArrowLeft className="h-4 w-4 mr-2" />
        Back to Jobs List
      </Button>

      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="border-b border-slate-100 bg-slate-50/60">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200/60 px-2.5 py-1 rounded-md w-fit mb-2">
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
            AI-Assisted Rubric Extraction
          </div>
          <CardTitle className="text-2xl font-bold text-slate-900">
            Create New Requisition
          </CardTitle>
          <CardDescription className="text-slate-500">
            Define your role requirements. The AI will analyze this job description to generate an objective, multi-criteria assessment rubric.
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-6 pt-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="jobTitle" className="font-semibold text-slate-800">
                  Job Title <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="jobTitle"
                  placeholder="e.g. Senior Machine Learning Engineer"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="shortlistCount" className="font-semibold text-slate-800">
                  Target Shortlist
                </Label>
                <Input
                  id="shortlistCount"
                  type="number"
                  min={1}
                  max={50}
                  value={shortlistCount}
                  onChange={(e) => setShortlistCount(parseInt(e.target.value, 10) || 5)}
                  disabled={isSubmitting}
                />
                <span className="text-[11px] text-slate-400">Max candidates to shortlist</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="jobDescription" className="font-semibold text-slate-800">
                Job Description & Requirements <span className="text-rose-500">*</span>
              </Label>
              <Textarea
                id="jobDescription"
                placeholder="Include responsibilities, required qualifications (must-have), preferred skills (nice-to-have), and domain requirements..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                disabled={isSubmitting}
                rows={12}
                className="font-sans leading-relaxed text-sm"
              />
              <span className="text-xs text-slate-500">
                Tip: The more detailed your requirements, the more precise the AI evidence extraction and rubric weights will be.
              </span>
            </div>

            <div className="p-4 rounded-xl bg-indigo-50/50 border border-indigo-100 flex items-start gap-3 text-xs text-slate-600">
              <CheckCircle2 className="h-5 w-5 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <strong className="text-slate-900">Next Step: Rubric Studio</strong>
                <p className="mt-0.5">
                  After saving, you'll review the AI-synthesized rubric containing must-have and nice-to-have criteria with customizable weights.
                </p>
              </div>
            </div>
          </CardContent>

          <CardFooter className="border-t border-slate-100 bg-slate-50/30 flex justify-end gap-3 py-4">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => navigate("/recruiter/jobs")}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-6"
            >
              {isSubmitting ? (
                <div className="flex items-center gap-2">
                  <LoadingSpinner size="sm" className="text-white" />
                  <span>Creating Requisition...</span>
                </div>
              ) : (
                <span className="flex items-center gap-1.5">
                  Save & Open Rubric Studio
                  <ArrowRight className="h-4 w-4" />
                </span>
              )}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
};
