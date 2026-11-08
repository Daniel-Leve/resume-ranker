import React, { useState, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Upload, FileText, CheckCircle2, AlertCircle, ArrowLeft, ArrowRight, Copy, Check } from "lucide-react";
import { marketplaceApi } from "../../lib/api";
import { useAuth } from "../auth/AuthContext";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "../../components/ui/card";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { EmptyState } from "../../components/shared/EmptyState";
import { useToast } from "../../components/ui/toast";

export const ApplyPage: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { candidateUser } = useAuth();

  const [name, setName] = useState(candidateUser?.name || "");
  const [email, setEmail] = useState(candidateUser?.email || "");
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadStep, setUploadStep] = useState<"idle" | "creating" | "uploading_s3" | "success">("idle");
  const [submissionResult, setSubmissionResult] = useState<{
    application_id: string;
    candidate_access_token: string;
  } | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: job, isLoading: isLoadingJob } = useQuery({
    queryKey: ["public-job", jobId],
    queryFn: () => marketplaceApi.getPublicJob(jobId!),
    enabled: Boolean(jobId),
  });

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const validateAndSetFile = (selectedFile: File) => {
    if (selectedFile.type !== "application/pdf") {
      toast({
        title: "Invalid File Type",
        description: "Please upload your resume in PDF format.",
        variant: "destructive",
      });
      return;
    }
    if (selectedFile.size > 10 * 1024 * 1024) {
      toast({
        title: "File Too Large",
        description: "PDF file size must be less than 10MB.",
        variant: "destructive",
      });
      return;
    }
    setFile(selectedFile);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndSetFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast({ title: "Name Required", description: "Please enter your full name.", variant: "destructive" });
      return;
    }
    if (!file) {
      toast({ title: "Resume Required", description: "Please attach your PDF resume.", variant: "destructive" });
      return;
    }
    if (!jobId) return;

    try {
      setIsSubmitting(true);
      setUploadStep("creating");

      // 1. Submit application to get presigned upload URL
      const appResult = await marketplaceApi.submitApplication(jobId, {
        candidate_name: name.trim(),
        email: email.trim() || undefined,
      });

      // 2. Direct upload resume PDF to S3
      setUploadStep("uploading_s3");
      await marketplaceApi.uploadPdfToS3(appResult.upload_url, file);

      setSubmissionResult({
        application_id: appResult.application_id,
        candidate_access_token: appResult.candidate_access_token,
      });
      setUploadStep("success");
      toast({
        title: "Application Submitted!",
        description: "Your resume was securely uploaded for AI screening.",
        variant: "default",
      });
    } catch (err: any) {
      setUploadStep("idle");
      toast({
        title: "Submission Failed",
        description: err.message || "An error occurred while uploading your resume.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyToken = () => {
    if (submissionResult?.candidate_access_token && navigator.clipboard) {
      navigator.clipboard.writeText(submissionResult.candidate_access_token);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2500);
      toast({
        title: "Token Copied",
        description: "Access token copied to clipboard.",
      });
    }
  };

  if (isLoadingJob) {
    return (
      <div className="py-24 flex justify-center">
        <LoadingSpinner size="lg" text="Loading application portal..." />
      </div>
    );
  }

  if (!job) {
    return (
      <EmptyState
        title="Position Unavailable"
        description="This job posting could not be retrieved."
        actionLabel="Back to Marketplace"
        onAction={() => navigate("/jobs")}
      />
    );
  }

  // Success view
  if (uploadStep === "success" && submissionResult) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <Card className="border-emerald-200 bg-gradient-to-b from-white to-emerald-50/20 shadow-xl overflow-hidden">
          <div className="h-2 bg-emerald-500 w-full" />
          <CardHeader className="text-center pt-8 pb-4">
            <div className="mx-auto h-16 w-16 bg-emerald-100 rounded-full flex items-center justify-center mb-3">
              <CheckCircle2 className="h-9 w-9 text-emerald-600" />
            </div>
            <CardTitle className="text-2xl font-bold text-slate-900">
              Application Successfully Received!
            </CardTitle>
            <CardDescription className="text-slate-600 text-sm max-w-md mx-auto mt-2">
              Your resume for <span className="font-semibold text-slate-900">{job.title}</span> has entered the automated extraction and AI evaluation pipeline.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6 px-8">
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex justify-between items-center text-sm border-b border-slate-100 pb-2">
                <span className="text-slate-500">Application Reference ID</span>
                <span className="font-mono font-semibold text-slate-800 text-xs sm:text-sm">
                  {submissionResult.application_id}
                </span>
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 block mb-1">
                  Candidate Access Token
                </label>
                <div className="flex items-center gap-2">
                  <div className="flex-1 font-mono text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-slate-800 break-all select-all">
                    {submissionResult.candidate_access_token}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleCopyToken}
                    className="shrink-0 h-10 px-3"
                  >
                    {copiedToken ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
                <p className="text-xs text-amber-700 bg-amber-50 p-2 rounded mt-2 border border-amber-200/60">
                  ⚠️ <strong>Note:</strong> This token has also been bound to your signed-in account. You can view progress anytime from your candidate dashboard.
                </p>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex flex-col sm:flex-row gap-3 pt-2 pb-8 px-8">
            <Button
              className="w-full sm:flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold"
              onClick={() => navigate("/candidate/dashboard")}
            >
              Go to Candidate Dashboard
            </Button>
            <Button
              variant="outline"
              className="w-full sm:flex-1"
              onClick={() => navigate("/jobs")}
            >
              Explore More Roles
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 py-4">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => navigate(`/jobs/${jobId}`)}
        className="text-slate-600 hover:text-slate-900 -ml-2"
      >
        <ArrowLeft className="h-4 w-4 mr-2" />
        Back to Requisition
      </Button>

      <Card className="border-slate-200 shadow-md">
        <CardHeader className="border-b border-slate-100 bg-slate-50/60">
          <Badge className="w-fit mb-1 bg-indigo-100 text-indigo-700 hover:bg-indigo-100">
            Direct Application
          </Badge>
          <CardTitle className="text-2xl font-bold text-slate-900">
            Apply for {job.title}
          </CardTitle>
          <CardDescription className="text-slate-600">
            Complete the form and attach your latest resume in PDF format.
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-6 pt-6">
            {/* Candidate Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="candidateName" className="font-semibold text-slate-800">
                  Full Name <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="candidateName"
                  placeholder="e.g. Alex Morgan"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="candidateEmail" className="font-semibold text-slate-800">
                  Email Address
                </Label>
                <Input
                  id="candidateEmail"
                  type="email"
                  placeholder="alex.morgan@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isSubmitting}
                />
                <span className="text-xs text-slate-400">Used for status and feedback notifications</span>
              </div>
            </div>

            {/* Resume File Upload Zone */}
            <div className="space-y-2">
              <Label className="font-semibold text-slate-800">
                Resume PDF <span className="text-rose-500">*</span>
              </Label>
              <div
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all duration-200 ${
                  dragActive
                    ? "border-indigo-600 bg-indigo-50/50"
                    : file
                    ? "border-emerald-400 bg-emerald-50/30"
                    : "border-slate-300 hover:border-indigo-400 bg-slate-50/50"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf"
                  onChange={handleFileInputChange}
                  className="hidden"
                />

                {file ? (
                  <div className="flex flex-col items-center gap-2">
                    <div className="h-12 w-12 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600">
                      <FileText className="h-6 w-6" />
                    </div>
                    <p className="font-semibold text-slate-900 text-sm">{file.name}</p>
                    <p className="text-xs text-slate-500">
                      {(file.size / 1024 / 1024).toFixed(2)} MB • Click or drag to replace
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <div className="h-12 w-12 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600">
                      <Upload className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900 text-sm">
                        Click to upload or drag & drop your PDF resume
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        PDF format only, up to 10MB
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Pipeline Notice */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-indigo-600 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-600 leading-relaxed">
                <strong className="text-slate-800">What happens next:</strong> Your document is securely stored in AWS S3, converted with Amazon Textract, vectorized, and evaluated objectively against the role rubric.
              </div>
            </div>
          </CardContent>

          <CardFooter className="border-t border-slate-100 bg-slate-50/30 flex justify-end gap-3 py-4">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => navigate(`/jobs/${jobId}`)}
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
                  <span>
                    {uploadStep === "creating" ? "Initializing..." : "Uploading PDF..."}
                  </span>
                </div>
              ) : (
                <span className="flex items-center gap-1.5">
                  Submit Application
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
