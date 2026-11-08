import React, { useState } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  XCircle,
  Clock,
  ArrowLeft,
  Sparkles,
  HelpCircle,
  TrendingUp,
  AlertTriangle,
  Lightbulb,
  Briefcase,
  ChevronRight,
  ShieldCheck,
} from "lucide-react";
import { candidateApi } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { EmptyState } from "../../components/shared/EmptyState";

export const CandidateFeedbackPage: React.FC = () => {
  const { jobId, applicationId } = useParams<{ jobId: string; applicationId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [accessTokenInput, setAccessTokenInput] = useState(searchParams.get("token") || "");
  const [submittedToken, setSubmittedToken] = useState(searchParams.get("token") || "");

  const {
    data: feedback,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["candidate-feedback", jobId, applicationId, submittedToken],
    queryFn: () => candidateApi.getApplicationFeedback(jobId!, applicationId!, submittedToken || undefined),
    enabled: Boolean(jobId && applicationId),
    retry: false,
  });

  const isPending = (error as any)?.status === 409 || feedback?.status === "PENDING";

  return (
    <div className="max-w-4xl mx-auto space-y-6 py-4">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => navigate("/candidate/dashboard")}
        className="text-slate-600 hover:text-slate-900 -ml-2"
      >
        <ArrowLeft className="h-4 w-4 mr-2" />
        Back to Dashboard
      </Button>

      {/* Loading State */}
      {isLoading && (
        <div className="py-24 flex justify-center">
          <LoadingSpinner size="lg" text="Retrieving assessment feedback..." />
        </div>
      )}

      {/* 409 or Pending State */}
      {!isLoading && isPending && (
        <Card className="border-amber-200/80 bg-gradient-to-b from-white to-amber-50/20 shadow-md">
          <CardHeader className="text-center pt-8 pb-4">
            <div className="mx-auto h-16 w-16 bg-amber-100 rounded-full flex items-center justify-center mb-3">
              <Clock className="h-8 w-8 text-amber-600 animate-pulse" />
            </div>
            <CardTitle className="text-2xl font-bold text-slate-900">
              Evaluation In Progress
            </CardTitle>
            <CardDescription className="text-slate-600 text-sm max-w-md mx-auto mt-2">
              The hiring team is currently finalizing the rubric evaluation for this role.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 px-8 max-w-lg mx-auto text-center">
            <p className="text-sm text-slate-600 leading-relaxed">
              Once screening reconciliations and human quality checks conclude, your personalized feedback report will appear here automatically.
            </p>
            <div className="p-4 bg-white rounded-xl border border-slate-200 text-xs text-slate-500 text-left space-y-2">
              <div className="flex justify-between">
                <span>Job ID:</span>
                <span className="font-mono text-slate-700">{jobId}</span>
              </div>
              <div className="flex justify-between">
                <span>Application ID:</span>
                <span className="font-mono text-slate-700">{applicationId}</span>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-center pb-8 pt-2">
            <Button variant="outline" onClick={() => refetch()} className="text-slate-700">
              Check Status Again
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Error without feedback (e.g. invalid token) */}
      {!isLoading && !isPending && isError && (
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="text-center">
            <div className="mx-auto h-12 w-12 bg-rose-100 rounded-full flex items-center justify-center mb-2">
              <AlertTriangle className="h-6 w-6 text-rose-600" />
            </div>
            <CardTitle className="text-xl font-bold text-slate-900">
              Access Token Required
            </CardTitle>
            <CardDescription className="text-slate-500">
              Please enter your candidate access token received during submission to unlock this report.
            </CardDescription>
          </CardHeader>
          <CardContent className="max-w-md mx-auto space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSubmittedToken(accessTokenInput.trim());
              }}
              className="space-y-3"
            >
              <Input
                placeholder="Paste Candidate Access Token..."
                value={accessTokenInput}
                onChange={(e) => setAccessTokenInput(e.target.value)}
                className="font-mono text-sm"
              />
              <Button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-500 text-white">
                Unlock Feedback
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Feedback Presentation */}
      {!isLoading && !isPending && feedback && (
        <div className="space-y-6">
          {/* Header Card */}
          <div
            className={`rounded-2xl p-8 border shadow-sm ${
              feedback.decision === "SHORTLISTED"
                ? "bg-gradient-to-r from-emerald-950 via-teal-900 to-slate-900 text-white border-emerald-800"
                : "bg-white text-slate-900 border-slate-200"
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  {feedback.decision === "SHORTLISTED" ? (
                    <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/30 px-3 py-1 font-semibold">
                      Shortlisted for Interview
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="px-3 py-1 font-semibold">
                      Decision: Not Selected
                    </Badge>
                  )}
                  <span className="text-xs text-slate-400 font-mono">App #{applicationId?.slice(0, 8)}</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  {feedback.decision === "SHORTLISTED"
                    ? "Congratulations! You've Been Shortlisted"
                    : "Application Assessment & Feedback"}
                </h1>
                <p
                  className={`text-sm ${
                    feedback.decision === "SHORTLISTED" ? "text-slate-300" : "text-slate-600"
                  }`}
                >
                  {feedback.decision === "SHORTLISTED"
                    ? "Your qualifications aligned strongly with the core evaluation criteria for this role."
                    : "Thank you for your interest. Here is transparent, objective feedback on your resume."}
                </p>
              </div>

              {feedback.decision === "SHORTLISTED" && (
                <div className="h-16 w-16 bg-emerald-500/20 border border-emerald-400/40 rounded-2xl flex items-center justify-center shrink-0">
                  <Sparkles className="h-8 w-8 text-emerald-300" />
                </div>
              )}
            </div>
          </div>

          {/* Feedback Body */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Strengths Card */}
            <Card className="border-slate-200 shadow-sm">
              <CardHeader className="pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2 text-emerald-700">
                  <TrendingUp className="h-5 w-5" />
                  <CardTitle className="text-lg font-bold text-slate-900">
                    Demonstrated Strengths
                  </CardTitle>
                </div>
                <CardDescription className="text-xs text-slate-500">
                  Specific skills and experience that scored highly against the rubric
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                {feedback.strengths && feedback.strengths.length > 0 ? (
                  <ul className="space-y-3">
                    {feedback.strengths.map((str, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{str}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500 italic">No specific strengths documented.</p>
                )}
              </CardContent>
            </Card>

            {/* Areas for Growth / Gaps */}
            <Card className="border-slate-200 shadow-sm">
              <CardHeader className="pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2 text-amber-700">
                  <Lightbulb className="h-5 w-5" />
                  <CardTitle className="text-lg font-bold text-slate-900">
                    Areas for Growth
                  </CardTitle>
                </div>
                <CardDescription className="text-xs text-slate-500">
                  Qualifications where the candidate profile differed from target requirements
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                {feedback.gaps && feedback.gaps.length > 0 ? (
                  <ul className="space-y-3">
                    {feedback.gaps.map((gap, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed">
                        <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0 mt-2" />
                        <span>{gap}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500 italic">No major requirement gaps noted.</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Actionable Recommendations */}
          {feedback.recommendations && feedback.recommendations.length > 0 && (
            <Card className="border-indigo-100 bg-indigo-50/30 shadow-sm">
              <CardHeader className="pb-2">
                <div className="flex items-center gap-2 text-indigo-700">
                  <ShieldCheck className="h-5 w-5" />
                  <CardTitle className="text-lg font-bold text-slate-900">
                    Next Steps & Recommendations
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {feedback.recommendations.map((rec, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-sm text-slate-700">
                      <ChevronRight className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {/* Bottom Actions */}
          <div className="flex justify-between items-center pt-4">
            <Button
              variant="outline"
              onClick={() => navigate("/candidate/dashboard")}
            >
              Back to Dashboard
            </Button>
            <Button
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
              onClick={() => navigate("/jobs")}
            >
              Browse More Opportunities
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
