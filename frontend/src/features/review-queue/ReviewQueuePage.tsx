import React, { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Eye,
  FileCheck2,
  MessageSquare,
  ShieldAlert,
} from "lucide-react";
import { recruiterApi } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "../../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { Textarea } from "../../components/ui/textarea";
import { Label } from "../../components/ui/label";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { EmptyState } from "../../components/shared/EmptyState";
import { useToast } from "../../components/ui/toast";
import type { ReviewQueueItem } from "../../types";

export const ReviewQueuePage: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [selectedCandidate, setSelectedCandidate] = useState<ReviewQueueItem | null>(null);
  const [actionType, setActionType] = useState<"promote" | "confirm_reject" | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");

  const {
    data: items = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["review-queue", jobId],
    queryFn: () => recruiterApi.getReviewQueue(jobId!),
    enabled: Boolean(jobId),
  });

  const actionMutation = useMutation({
    mutationFn: ({
      candidateId,
      action,
      notes,
    }: {
      candidateId: string;
      action: "promote" | "confirm_reject";
      notes?: string;
    }) => recruiterApi.takeReviewAction(jobId!, candidateId, action, notes),
    onSuccess: (_, variables) => {
      toast({
        title: variables.action === "promote" ? "Candidate Promoted" : "Candidate Rejected",
        description: "The triage action has been permanently recorded.",
        variant: "default",
      });
      setSelectedCandidate(null);
      setActionType(null);
      setReviewNotes("");
      queryClient.invalidateQueries({ queryKey: ["review-queue", jobId] });
      queryClient.invalidateQueries({ queryKey: ["recruiter-applications", jobId] });
    },
    onError: (err: any) => {
      toast({
        title: "Triage Action Failed",
        description: err.message || "Failed to submit review resolution.",
        variant: "destructive",
      });
    },
  });

  const handleOpenAction = (item: ReviewQueueItem, action: "promote" | "confirm_reject") => {
    setSelectedCandidate(item);
    setActionType(action);
    setReviewNotes("");
  };

  const handleConfirmAction = () => {
    if (!selectedCandidate || !actionType) return;
    actionMutation.mutate({
      candidateId: selectedCandidate.candidate_id,
      action: actionType,
      notes: reviewNotes.trim() || undefined,
    });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 py-4">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => navigate(`/recruiter/jobs/${jobId}/candidates`)}
        className="text-slate-600 hover:text-slate-900 -ml-2"
      >
        <ArrowLeft className="h-4 w-4 mr-1.5" />
        Back to Candidate Pipeline
      </Button>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Human Review Queue
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Reconcile borderline candidates and flagged criteria evaluations requiring human oversight.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
          className="text-slate-600 self-start sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 mr-1.5 ${isFetching ? "animate-spin" : ""}`} />
          Refresh Queue
        </Button>
      </div>

      {isLoading ? (
        <div className="py-24 flex justify-center">
          <LoadingSpinner size="lg" text="Loading triage cases..." />
        </div>
      ) : isError ? (
        <EmptyState
          title="Could not load review queue"
          description="Failed to fetch cases from API endpoint."
          actionLabel="Try Again"
          onAction={() => refetch()}
        />
      ) : items.length === 0 ? (
        <Card className="border-emerald-200 bg-emerald-50/20 py-12 text-center">
          <CardContent className="space-y-3">
            <CheckCircle2 className="h-12 w-12 text-emerald-600 mx-auto" />
            <h3 className="text-xl font-bold text-slate-900">Review Queue is Clear!</h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              All borderline cases for this requisition have been resolved.
            </p>
            <div className="pt-2">
              <Button
                onClick={() => navigate(`/recruiter/jobs/${jobId}/candidates`)}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs"
              >
                Back to Pipeline
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <Card key={item.candidate_id} className="border-amber-200/80 bg-white shadow-sm hover:shadow-md transition-shadow">
              <CardHeader className="p-5 pb-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-base font-bold text-slate-900">
                        {item.candidate_name || item.candidate_id}
                      </CardTitle>
                      <Badge variant="warning" className="text-[10px]">
                        Requires Decision
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-400 font-mono mt-0.5">
                      Candidate ID: {item.candidate_id}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">Screening Score:</span>
                    <span className="text-lg font-bold font-mono text-slate-900">
                      {item.score != null ? Math.round(item.score) : "—"}
                    </span>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-5 pt-0 space-y-3">
                {/* Flag Reasons */}
                {(item.flag_reasons || item.reason) && (
                  <div className="bg-amber-50/60 border border-amber-200/60 p-3 rounded-lg space-y-1">
                    <div className="text-[11px] font-bold text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                      Trigger Reasons
                    </div>
                    <ul className="text-xs text-slate-700 space-y-1 pl-4 list-disc">
                      {(item.flag_reasons || [item.reason]).filter((r): r is string => Boolean(r)).map((r, ridx) => (
                        <li key={ridx}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>

              <CardFooter className="p-4 bg-slate-50/60 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    navigate(`/recruiter/jobs/${jobId}/candidates/${item.candidate_id}`)
                  }
                  className="text-xs text-slate-700"
                >
                  <Eye className="h-3.5 w-3.5 mr-1" />
                  Inspect Full Report & Resume
                </Button>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleOpenAction(item, "confirm_reject")}
                    className="text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                  >
                    <XCircle className="h-3.5 w-3.5 mr-1" />
                    Confirm Rejection
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => handleOpenAction(item, "promote")}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs shadow-sm"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                    Promote to Shortlist
                  </Button>
                </div>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Decision Resolution Dialog */}
      <Dialog
        open={Boolean(selectedCandidate && actionType)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedCandidate(null);
            setActionType(null);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {actionType === "promote" ? "Promote Candidate to Shortlist" : "Confirm Candidate Rejection"}
            </DialogTitle>
            <DialogDescription>
              Candidate: <strong>{selectedCandidate?.candidate_name || selectedCandidate?.candidate_id}</strong>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <Label htmlFor="reviewNotes" className="text-xs font-semibold text-slate-700">
              Reviewer Justification / Audit Notes
            </Label>
            <Textarea
              id="reviewNotes"
              placeholder={
                actionType === "promote"
                  ? "e.g. Exceptional domain experience compensates for missing secondary qualification..."
                  : "e.g. Confirmed must-have Python experience is insufficient based on resume evidence..."
              }
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              rows={4}
              className="text-xs"
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedCandidate(null);
                setActionType(null);
              }}
              disabled={actionMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleConfirmAction}
              disabled={actionMutation.isPending}
              className={
                actionType === "promote"
                  ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                  : "bg-rose-600 hover:bg-rose-500 text-white"
              }
            >
              {actionMutation.isPending ? "Recording..." : "Confirm & Save Decision"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
