import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { recruiterApi } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { useToast } from "../../components/ui/toast";

/** Explicit opt-in: ordinary workspace loads never create a tenant. */
export const RecruiterOnboardingPage: React.FC = () => {
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await recruiterApi.createInitialTenant(name.trim());
      toast({ title: "Organization created", description: "You are now the administrator of this organization." });
      navigate("/recruiter/dashboard", { replace: true });
    } catch (error: any) {
      toast({ title: "Organization setup failed", description: error.message || "Please try again.", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return <div className="max-w-md mx-auto py-12"><Card><CardHeader><CardTitle>Set up your organization</CardTitle><CardDescription>This explicit action creates your first recruiter organization. It does not affect candidate applications.</CardDescription></CardHeader><CardContent><form onSubmit={submit} className="space-y-4"><div className="space-y-2"><Label htmlFor="organization-name">Organization name</Label><Input id="organization-name" value={name} onChange={(e) => setName(e.target.value)} required disabled={submitting} /></div><Button type="submit" disabled={submitting} className="w-full">{submitting ? "Creating…" : "Create organization"}</Button></form></CardContent></Card></div>;
};
