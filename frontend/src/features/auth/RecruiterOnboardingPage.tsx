import React, { useState } from "react";
import { Building2, ShieldCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { recruiterApi } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { useToast } from "../../components/ui/toast";

/** Explicit opt-in: ordinary workspace loads never create a tenant. */
export const RecruiterOnboardingPage: React.FC = () => {
  const [name, setName] = useState(""); const [submitting, setSubmitting] = useState(false); const navigate = useNavigate(); const { toast } = useToast();
  const submit = async (event: React.FormEvent) => { event.preventDefault(); if (!name.trim()) return; setSubmitting(true); try { await recruiterApi.createInitialTenant(name.trim()); toast({ title: "Organization created", description: "You are now the administrator of this organization.", variant: "success" }); navigate("/recruiter/dashboard", { replace: true }); } catch { toast({ title: "Organization setup failed", description: "We could not create the organization. Check your eligibility and try again.", variant: "destructive" }); } finally { setSubmitting(false); } };
  return <div className="mx-auto max-w-xl py-8"><Card className="border-slate-200 shadow-sm"><CardHeader><span className="grid h-11 w-11 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Building2 className="h-5 w-5" /></span><CardTitle className="mt-4 text-2xl">Set up your organization</CardTitle><CardDescription>Organization setup is an explicit recruiter action. It does not affect candidate accounts or applications.</CardDescription></CardHeader><CardContent><form onSubmit={submit} className="space-y-5"><div className="space-y-1.5"><Label htmlFor="organization-name">Organization name</Label><Input id="organization-name" value={name} onChange={(event) => setName(event.target.value)} disabled={submitting} required autoComplete="organization" /></div><div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600"><p className="flex items-center gap-2 font-medium text-slate-800"><ShieldCheck className="h-4 w-4 text-indigo-600" />Recruiter access is organization-scoped</p><p className="mt-1 text-xs leading-5">Only use this setup when you are authorized to create the first organization. Existing members should ask an administrator for access.</p></div><Button type="submit" className="w-full" disabled={submitting}>{submitting ? "Creating organization…" : "Create organization"}</Button></form></CardContent></Card></div>;
};
