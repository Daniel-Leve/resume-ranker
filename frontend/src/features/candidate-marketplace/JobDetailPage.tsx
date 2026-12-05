import React from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Building, MapPin, Calendar, CheckCircle2, ShieldCheck, ArrowRight, Share2 } from "lucide-react";
import { marketplaceApi } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { EmptyState } from "../../components/shared/EmptyState";
import { formatDate } from "../../lib/utils";
import { useToast } from "../../components/ui/toast";

export const JobDetailPage: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const { data: job, isLoading, isError } = useQuery({
    queryKey: ["public-job", jobId],
    queryFn: () => marketplaceApi.getPublicJob(jobId!),
    enabled: Boolean(jobId),
  });

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      toast({
        title: "Link Copied",
        description: "Job posting link copied to your clipboard.",
        variant: "default",
      });
    }
  };

  if (isLoading) {
    return (
      <div className="py-24 flex justify-center">
        <LoadingSpinner size="lg" text="Loading position details..." />
      </div>
    );
  }

  if (isError || !job) {
    return (
      <EmptyState
        title="Job Not Found"
        description="The requisition you are looking for does not exist or has been archived."
        actionLabel="Back to Marketplace"
        onAction={() => navigate("/jobs")}
      />
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Back Button */}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => navigate("/jobs")}
        className="text-slate-600 hover:text-slate-900 -ml-2"
      >
        <ArrowLeft className="h-4 w-4 mr-2" />
        Back to All Positions
      </Button>

      {/* Main Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b border-slate-100">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <Badge variant={job.status === "ACTIVE" ? "success" : "secondary"}>
                {job.status === "ACTIVE" ? "Accepting Applications" : job.status}
              </Badge>
              {job.rubric_status === "APPROVED" && (
                <Badge variant="outline" className="border-teal-300 text-teal-700 bg-teal-50 flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Objective AI Rubric Ready
                </Badge>
              )}
            </div>
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
              {job.title}
            </h1>
            <div className="flex flex-wrap items-center gap-4 text-sm text-slate-600">
              <span className="flex items-center gap-1.5 font-medium text-slate-800">
                <Building className="h-4 w-4 text-slate-400" />
                Verified Organization
              </span>
              <span className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-slate-400" />
                {job.location || "Location not provided"}
              </span>
              {job.created_at && (
                <span className="flex items-center gap-1.5 text-slate-400">
                  <Calendar className="h-4 w-4" />
                  Posted {formatDate(job.created_at)}
                </span>
              )}
            </div>
          </div>

          <div className="flex sm:flex-col items-center gap-3 shrink-0">
            <Button
              size="lg"
              onClick={() => navigate(`/jobs/${job.job_id}/apply`)}
              className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-md px-8 h-12"
            >
              Apply for Role
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleShare}
              className="w-full sm:w-auto text-slate-600"
            >
              <Share2 className="h-4 w-4 mr-2" />
              Share Link
            </Button>
          </div>
        </div>

        {/* Value Proposition Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-6 border-b border-slate-100 bg-slate-50/50 rounded-xl px-4 my-6">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-indigo-600 shrink-0" />
            <div className="text-xs">
              <p className="font-semibold text-slate-900">Direct S3 Processing</p>
              <p className="text-slate-500">Fast & secure resume upload</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-teal-600 shrink-0" />
            <div className="text-xs">
              <p className="font-semibold text-slate-900">Objective Evaluation</p>
              <p className="text-slate-500">Grounded in verified evidence</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Calendar className="h-5 w-5 text-indigo-600 shrink-0" />
            <div className="text-xs">
              <p className="font-semibold text-slate-900">Transparent Feedback</p>
              <p className="text-slate-500">Actionable gap analysis</p>
            </div>
          </div>
        </div>

        {/* Job Description Content */}
        <div className="space-y-6 pt-2">
          <h2 className="text-xl font-bold text-slate-900">About the Role</h2>
          <div className="prose prose-slate max-w-none text-slate-700 leading-relaxed whitespace-pre-line text-sm sm:text-base">
            {job.description}
          </div>
        </div>
      </div>

      {/* Call to Action Footer */}
      <div className="bg-slate-900 text-white rounded-2xl p-8 flex flex-col sm:flex-row items-center justify-between gap-6 shadow-lg">
        <div>
          <h3 className="text-xl font-bold">Ready to apply?</h3>
          <p className="text-slate-400 text-sm mt-1">
            Submit your PDF resume in under two minutes. Real-time screening and feedback guaranteed.
          </p>
        </div>
        <Button
          size="lg"
          onClick={() => navigate(`/jobs/${job.job_id}/apply`)}
          className="bg-indigo-500 hover:bg-indigo-400 text-white font-semibold px-8 h-12 shrink-0"
        >
          Submit Resume
          <ArrowRight className="h-4 w-4 ml-2" />
        </Button>
      </div>
    </div>
  );
};
