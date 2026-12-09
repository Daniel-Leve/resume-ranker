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
import { getRecruiterTenantId, recruiterApi } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "../../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { Textarea } from "../../components/ui/textarea";
import { Label } from "../../components/ui/label";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { EmptyState } from "../../components/shared/EmptyState";
import { useToast } from "../../components/ui/toast";
import type { ReconciliationResult, ReviewQueueItem } from "../../types";

export const ReviewQueuePage: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [selectedCandidate, setSelectedCandidate] = useState<ReviewQueueItem | null>(null);
  const [actionType, setActionType] = useState<"promote" | "confirm_reject" | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [selectedApplicationIds, setSelectedApplicationIds] = useState<string[]>([]);
  const [isReconcileDialogOpen, setIsReconcileDialogOpen] = useState(false);
  const [reconciliationResult, setReconciliationResult] = useState<ReconciliationResult | null>(null);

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

  const { data: screeningResults } = useQuery({
    queryKey: ["screening-results", jobId],
    queryFn: () => recruiterApi.getScreeningResults(jobId!),
    enabled: Boolean(jobId),
    retry: false,
  });
  const { data: profile } = useQuery({
    queryKey: ["recruiter-profile"],
    queryFn: recruiterApi.getProfile,
    retry: false,
  });
  const { data: currentTenantId } = useQuery({
    queryKey: ["current-recruiter-tenant"],
    queryFn: getRecruiterTenantId,
    retry: false,
  });
  const isAdmin = profile?.tenants.some((tenant) => tenant.tenant_id === currentTenantId && tenant.role === "ADMIN") ?? false;
  const screeningRunId = screeningResults?.screening_run_id;
  const eligibleItems = items.filter((item) => item.status === "NEEDS_REVIEW" && Boolean(item.application_id || item.payload?.application_id));
  const eligibleApplicationIds = eligibleItems.map((item) => item.application_id || item.payload?.application_id!).filter(Boolean);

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

  const reconcileMutation = useMutation({
    mutationFn: () => recruiterApi.reconcileRecommendations(jobId!, screeningRunId!, selectedApplicationIds),
    onSuccess: (result) => {
      setReconciliationResult(result);
      setSelectedApplicationIds([]);
      setIsReconcileDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["review-queue", jobId] });
      queryClient.invalidateQueries({ queryKey: ["screening-results", jobId] });
      queryClient.invalidateQueries({ queryKey: ["screening-status", jobId] });
      queryClient.invalidateQueries({ queryKey: ["recruiter-applications", jobId] });
      queryClient.invalidateQueries({ queryKey: ["candidate-report", jobId] });
      const changed = result.reconciled.length;
      const retained = result.unchanged.length;
      const failed = result.failures.length;
      toast({
        title: changed ? "Recommendations re-evaluated" : "No recommendation changed",
        description: `${changed} updated, ${retained} unchanged, ${failed} could not be re-evaluated.`,
        variant: failed ? "destructive" : "default",
      });
    },
    onError: (err: any) => {
      toast({
        title: "Could not re-evaluate recommendations",
        description: err.message || "The stored assessment could not be re-reconciled.",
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

  const toggleApplication = (applicationId: string, checked: boolean) => {
    setSelectedApplicationIds((selected) => checked
      ? [...new Set([...selected, applicationId])]
      : selected.filter((id) => id !== applicationId));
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

      {reconciliationResult && (
        <Card className="border-indigo-200 bg-indigo-50/40">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-sm text-indigo-950">Latest re-evaluation results</CardTitle>
            <CardDescription className="text-xs text-indigo-800">
              Stored assessments were reused. No resume processing, retrieval, reranking, or AI evaluation was run.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-2 space-y-2 text-xs text-slate-700">
            {reconciliationResult.reconciled.map((entry) => (
              <p key={`changed-${entry.application_id}`}><span className="font-semibold">{entry.recommendation === "RECOMMENDED_REJECT" ? "Recommended rejection" : "Recommended shortlist"}:</span> {entry.reason || "Recommendation updated."}</p>
            ))}
            {reconciliationResult.unchanged.map((entry) => (
              <p key={`unchanged-${entry.application_id}`}><span className="font-semibold">Still requires review:</span> {entry.reason || entry.code}</p>
            ))}
            {reconciliationResult.failures.map((entry) => (
              <p key={`failed-${entry.application_id}`}><span className="font-semibold">Not re-evaluated:</span> {entry.code || "The assessment is ineligible."}</p>
            ))}
          </CardContent>
        </Card>
      )}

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
          {isAdmin && (
            <Card className="border-indigo-200 bg-indigo-50/30">
              <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Re-evaluate recommendations</p>
                  <p className="text-xs text-slate-600 mt-1">Reuses the selected candidates’ stored, verified assessments. It does not run Textract, Voyage, or Groq.</p>
                  {!screeningRunId && <p className="text-xs text-amber-700 mt-1">The latest screening run is unavailable, so re-evaluation cannot be submitted yet.</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      aria-label="Select all eligible unresolved review items"
                      checked={eligibleApplicationIds.length > 0 && eligibleApplicationIds.every((id) => selectedApplicationIds.includes(id))}
                      onChange={(event) => setSelectedApplicationIds(event.target.checked ? eligibleApplicationIds : [])}
                    />
                    Select eligible ({eligibleApplicationIds.length})
                  </label>
                  <Button
                    size="sm"
                    disabled={!screeningRunId || selectedApplicationIds.length === 0 || reconcileMutation.isPending}
                    onClick={() => setIsReconcileDialogOpen(true)}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs"
                  >
                    <FileCheck2 className="h-3.5 w-3.5 mr-1" />
                    {reconcileMutation.isPending ? "Re-evaluating…" : `Re-evaluate ${selectedApplicationIds.length || ""} recommendation${selectedApplicationIds.length === 1 ? "" : "s"}`}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
          {!isAdmin && profile && (
            <p className="text-xs text-slate-500">Only an organization administrator can re-evaluate stored recommendations. Server authorization is enforced for this action.</p>
          )}
          {items.map((item) => {
            const reviewReasons = [...(item.flag_reasons || []), ...(item.reason ? [item.reason] : [])];
            return (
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
                    {isAdmin && (item.application_id || item.payload?.application_id) && (
                      <label className="mt-2 flex items-center gap-2 text-xs text-slate-600">
                        <input
                          type="checkbox"
                          aria-label={`Select ${item.candidate_name || item.candidate_id} for recommendation re-evaluation`}
                          checked={selectedApplicationIds.includes(item.application_id || item.payload?.application_id || "")}
                          onChange={(event) => toggleApplication(item.application_id || item.payload?.application_id || "", event.target.checked)}
                        />
                        Re-evaluate this stored assessment
                      </label>
                    )}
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
                {reviewReasons.length > 0 && (
                  <div className="bg-amber-50/60 border border-amber-200/60 p-3 rounded-lg space-y-1">
                    <div className="text-[11px] font-bold text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                      Trigger Reasons
                    </div>
                    <ul className="text-xs text-slate-700 space-y-1 pl-4 list-disc">
                      {reviewReasons.map((r, ridx) => (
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
            );
          })}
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

      <Dialog open={isReconcileDialogOpen} onOpenChange={setIsReconcileDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Re-evaluate selected recommendations?</DialogTitle>
            <DialogDescription>
              This will apply the current reconciliation policy to {selectedApplicationIds.length} selected stored assessment{selectedApplicationIds.length === 1 ? "" : "s"}. It does not reprocess resumes or call AI providers, and confirmed recruiter decisions are preserved.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsReconcileDialogOpen(false)} disabled={reconcileMutation.isPending}>Cancel</Button>
            <Button size="sm" onClick={() => reconcileMutation.mutate()} disabled={reconcileMutation.isPending} className="bg-indigo-600 hover:bg-indigo-500 text-white">
              {reconcileMutation.isPending ? "Re-evaluating…" : "Re-evaluate recommendations"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
