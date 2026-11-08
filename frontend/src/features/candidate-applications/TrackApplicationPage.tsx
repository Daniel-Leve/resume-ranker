import React, { useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, CheckCircle2, Clock, AlertCircle, ArrowLeft, RefreshCw, FileText, Cpu, Target, Award } from "lucide-react";
import { candidateApi } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";

export const TrackApplicationPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [jobId, setJobId] = useState(searchParams.get("jobId") || "");
  const [applicationId, setApplicationId] = useState(searchParams.get("appId") || "");
  const [queried, setQueried] = useState(Boolean(searchParams.get("jobId") && searchParams.get("appId")));

  const {
    data: statusData,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["application-status", jobId, applicationId],
    queryFn: () => candidateApi.getApplicationStatus(jobId, applicationId),
    enabled: queried && Boolean(jobId && applicationId),
    refetchInterval: (query) => {
      const data = query.state.data;
      if (data?.status === "PROCESSED" || data?.decision) return false;
      return 6000; // poll every 6s while in flight
    },
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (jobId.trim() && applicationId.trim()) {
      setQueried(true);
    }
  };

  const getStepStatus = (stepIndex: number, currentStatus?: string) => {
    // Current status may be: PENDING_UPLOAD, UPLOADED, EXTRACTED, INDEXED, SCREENED, PROCESSED
    const statusOrder: Record<string, number> = {
      PENDING_UPLOAD: 0,
      UPLOADED: 1,
      EXTRACTED: 2,
      INDEXED: 3,
      SCREENED: 4,
      PROCESSED: 4,
    };

    const currentOrder = statusOrder[currentStatus || ""] ?? (currentStatus ? 3 : 0);

    if (currentOrder > stepIndex) return "completed";
    if (currentOrder === stepIndex) return "active";
    return "pending";
  };

  const steps = [
    {
      title: "1. S3 Resume Storage",
      desc: "Document securely uploaded to dedicated AWS S3 bucket",
      icon: FileText,
    },
    {
      title: "2. Textract Text Extraction",
      desc: "AWS Textract OCR extracts clean text content and structure",
      icon: Cpu,
    },
    {
      title: "3. Vector Embeddings & Indexing",
      desc: "Voyage AI embeddings indexed in MongoDB Atlas Vector Search",
      icon: Target,
    },
    {
      title: "4. Semantic Matching & Rubric Evaluation",
      desc: "Evidence-grounded scoring against approved role criteria",
      icon: Award,
    },
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-6 py-4">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => navigate("/candidate/dashboard")}
        className="text-slate-600 hover:text-slate-900 -ml-2"
      >
        <ArrowLeft className="h-4 w-4 mr-2" />
        Back to Dashboard
      </Button>

      {/* Query Card */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle className="text-xl font-bold text-slate-900">
            Track Application Pipeline
          </CardTitle>
          <CardDescription className="text-slate-500 text-sm">
            Enter your Job ID and Application Reference ID to inspect the real-time AI processing stage.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSearch} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="trackJobId" className="text-xs font-semibold text-slate-700">
                Job ID
              </Label>
              <Input
                id="trackJobId"
                placeholder="e.g. job-py-01"
                value={jobId}
                onChange={(e) => setJobId(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="trackAppId" className="text-xs font-semibold text-slate-700">
                Application ID
              </Label>
              <Input
                id="trackAppId"
                placeholder="e.g. app-12345"
                value={applicationId}
                onChange={(e) => setApplicationId(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-2 flex justify-end gap-3 pt-2">
              <Button type="submit" className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium">
                <Search className="h-4 w-4 mr-1.5" />
                Track Status
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Status Result */}
      {isLoading && (
        <div className="py-16 flex justify-center">
          <LoadingSpinner size="lg" text="Querying processing pipeline..." />
        </div>
      )}

      {!isLoading && queried && isError && (
        <Card className="border-rose-200 bg-rose-50/30 p-6 text-center">
          <AlertCircle className="h-8 w-8 text-rose-500 mx-auto mb-2" />
          <h3 className="font-bold text-slate-900">Application Not Found</h3>
          <p className="text-sm text-slate-600 mt-1">
            Could not find an application with the provided Job ID and Application ID.
          </p>
        </Card>
      )}

      {!isLoading && queried && statusData && (
        <Card className="border-slate-200 shadow-md">
          <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <CardTitle className="text-lg font-bold text-slate-900">
                Pipeline Lifecycle Status
              </CardTitle>
              <CardDescription className="text-xs text-slate-500 font-mono mt-0.5">
                Ref: {applicationId}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => refetch()}
                disabled={isFetching}
                className="text-xs text-slate-600"
              >
                <RefreshCw className={`h-3.5 w-3.5 mr-1 ${isFetching ? "animate-spin" : ""}`} />
                Refresh
              </Button>
              <Badge variant={statusData.decision ? "success" : "outline"} className="capitalize">
                {statusData.decision || statusData.status || "In Progress"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="pt-6 space-y-6">
            {/* Stepper */}
            <div className="space-y-6">
              {steps.map((step, idx) => {
                const stepState = getStepStatus(idx, statusData.status);
                const Icon = step.icon;

                return (
                  <div key={idx} className="flex items-start gap-4">
                    <div className="flex flex-col items-center">
                      <div
                        className={`h-10 w-10 rounded-full flex items-center justify-center transition-colors ${
                          stepState === "completed"
                            ? "bg-emerald-100 text-emerald-700 font-bold"
                            : stepState === "active"
                            ? "bg-indigo-600 text-white animate-pulse"
                            : "bg-slate-100 text-slate-400"
                        }`}
                      >
                        {stepState === "completed" ? (
                          <CheckCircle2 className="h-5 w-5" />
                        ) : (
                          <Icon className="h-5 w-5" />
                        )}
                      </div>
                      {idx < steps.length - 1 && (
                        <div
                          className={`w-0.5 h-12 my-1 transition-colors ${
                            stepState === "completed" ? "bg-emerald-300" : "bg-slate-200"
                          }`}
                        />
                      )}
                    </div>
                    <div className="pt-1.5 flex-1">
                      <div className="flex items-center justify-between">
                        <h4
                          className={`text-sm font-bold ${
                            stepState === "completed"
                              ? "text-slate-900"
                              : stepState === "active"
                              ? "text-indigo-600"
                              : "text-slate-400"
                          }`}
                        >
                          {step.title}
                        </h4>
                        {stepState === "completed" && (
                          <span className="text-xs font-semibold text-emerald-600">Complete</span>
                        )}
                        {stepState === "active" && (
                          <span className="text-xs font-semibold text-indigo-600">Processing...</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{step.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Direct Feedback Button if decision ready */}
            {statusData.decision && (
              <div className="pt-4 border-t border-slate-100 flex justify-end">
                <Button
                  onClick={() => navigate(`/candidate/feedback/${jobId}/${applicationId}`)}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs"
                >
                  View Full Feedback Report
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};
