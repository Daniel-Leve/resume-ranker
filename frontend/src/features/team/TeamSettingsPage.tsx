import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Users,
  Shield,
  UserPlus,
  Trash2,
  Copy,
  Check,
  AlertCircle,
  RefreshCw,
  KeyRound,
} from "lucide-react";
import { recruiterApi } from "../../lib/api";
import { useAuth } from "../auth/AuthContext";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Badge } from "../../components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { EmptyState } from "../../components/shared/EmptyState";
import { useToast } from "../../components/ui/toast";
import { formatDate } from "../../lib/utils";
import type { TenantMember } from "../../types";

export const TeamSettingsPage: React.FC = () => {
  const { recruiterUser } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newUserSub, setNewUserSub] = useState("");
  const [newRole, setNewRole] = useState<"ADMIN" | "MEMBER">("MEMBER");
  const [copiedId, setCopiedId] = useState(false);

  const { data: profile } = useQuery({
    queryKey: ["recruiter-profile"],
    queryFn: () => recruiterApi.getProfile(),
  });

  const {
    data: members = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["team-members"],
    queryFn: () => recruiterApi.getTeamMembers(),
  });

  const addMemberMutation = useMutation({
    mutationFn: () => recruiterApi.addTeamMember(newUserSub.trim(), newRole),
    onSuccess: () => {
      toast({ title: "Member Added", description: "Team member has been assigned to this workspace." });
      setIsAddOpen(false);
      setNewUserSub("");
      queryClient.invalidateQueries({ queryKey: ["team-members"] });
    },
    onError: (err: any) => {
      toast({
        title: "Could Not Add Member",
        description: err.message || "Failed to add member to tenant.",
        variant: "destructive",
      });
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: (userSub: string) => recruiterApi.removeTeamMember(userSub),
    onSuccess: () => {
      toast({ title: "Member Removed", description: "Access has been revoked." });
      queryClient.invalidateQueries({ queryKey: ["team-members"] });
    },
    onError: (err: any) => {
      toast({
        title: "Revocation Failed",
        description: err.message || "Failed to remove member.",
        variant: "destructive",
      });
    },
  });

  const handleCopySub = () => {
    if (recruiterUser?.sub && navigator.clipboard) {
      navigator.clipboard.writeText(recruiterUser.sub);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
      toast({ title: "Copied", description: "Cognito sub copied to clipboard." });
    }
  };

  const adminCount = members.filter((m) => m.role === "ADMIN").length;

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
          Workspace Settings & Team Access
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Manage tenant membership, recruiter credentials, and security permissions.
        </p>
      </div>

      {/* Recruiter Identity Card */}
      <Card className="border-slate-200/80 shadow-sm">
        <CardHeader className="border-b border-slate-100 bg-slate-50/50 pb-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-indigo-600" />
            <CardTitle className="text-base font-bold text-slate-900">
              Authenticated Recruiter Identity
            </CardTitle>
          </div>
          <CardDescription className="text-xs text-slate-500">
            Current session claims validated by Amazon Cognito User Pool authorizer
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-xs font-semibold text-slate-500 block">Email Address</span>
              <span className="font-medium text-slate-800">{recruiterUser?.email || "Unknown"}</span>
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500 block">Cognito Subject (sub)</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-slate-800 bg-slate-100 px-2 py-0.5 rounded truncate">
                  {recruiterUser?.sub}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleCopySub}
                  className="h-7 px-2 text-slate-500 hover:text-slate-900"
                >
                  {copiedId ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Team Members Management */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Workspace Members ({members.length})</h2>
            <p className="text-xs text-slate-500">
              Users authorized to review applicants and approve rubrics for this organization.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="text-xs text-slate-600"
            >
              <RefreshCw className={`h-3.5 w-3.5 mr-1 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => setIsAddOpen(true)}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs shadow-sm"
            >
              <UserPlus className="h-3.5 w-3.5 mr-1.5" />
              Add Member
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="py-20 flex justify-center">
            <LoadingSpinner size="lg" text="Retrieving tenant members..." />
          </div>
        ) : isError ? (
          <EmptyState
            title="Could not load team members"
            description="Failed to communicate with tenant membership endpoint."
            actionLabel="Try Again"
            onAction={() => refetch()}
          />
        ) : members.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No additional team members"
            description="Invite colleagues using their verified Cognito User Sub."
            actionLabel="Add First Member"
            onAction={() => setIsAddOpen(true)}
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-50/80">
                <TableRow>
                  <TableHead className="w-[45%]">Cognito User Sub</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Added On</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((mem) => {
                  const isCurrent = mem.user_sub === recruiterUser?.sub;
                  const isLastAdmin = mem.role === "ADMIN" && adminCount <= 1;

                  return (
                    <TableRow key={mem.user_sub} className="hover:bg-slate-50/50">
                      <TableCell className="font-mono text-xs text-slate-800">
                        <div className="flex items-center gap-2">
                          <span className="truncate max-w-xs">{mem.user_sub}</span>
                          {isCurrent && (
                            <Badge variant="outline" className="text-[10px] text-indigo-700 bg-indigo-50 border-indigo-200">
                              You
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={mem.role === "ADMIN" ? "success" : "secondary"}>
                          {mem.role}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">
                        {mem.created_at ? formatDate(mem.created_at) : "Active"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={isLastAdmin || removeMemberMutation.isPending}
                          onClick={() => {
                            if (window.confirm(`Revoke tenant membership for ${mem.user_sub}?`)) {
                              removeMemberMutation.mutate(mem.user_sub);
                            }
                          }}
                          className="h-8 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                          title={isLastAdmin ? "Cannot remove last remaining organization administrator." : "Remove member"}
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-1" />
                          Remove
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Add Member Dialog */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Team Member</DialogTitle>
            <DialogDescription>
              Grant an authenticated Cognito user access to this recruiter workspace.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="newUserSub" className="text-xs font-semibold text-slate-700">
                Cognito User Sub
              </Label>
              <Input
                id="newUserSub"
                placeholder="e.g. 544a0e91-7299-4d69-a1b7-..."
                value={newUserSub}
                onChange={(e) => setNewUserSub(e.target.value)}
                className="font-mono text-xs"
              />
              <span className="text-[11px] text-slate-500">
                The target user must have an active Cognito account in the user pool.
              </span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="newRole" className="text-xs font-semibold text-slate-700">
                Permission Role
              </Label>
              <select
                id="newRole"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as "ADMIN" | "MEMBER")}
                className="w-full h-10 px-3 rounded-md border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="MEMBER">MEMBER (Can view candidates, jobs, and run screening)</option>
                <option value="ADMIN">ADMIN (Full access including team management)</option>
              </select>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsAddOpen(false)}
              disabled={addMemberMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={() => addMemberMutation.mutate()}
              disabled={!newUserSub.trim() || addMemberMutation.isPending}
              className="bg-indigo-600 hover:bg-indigo-500 text-white"
            >
              {addMemberMutation.isPending ? "Adding..." : "Add to Organization"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
