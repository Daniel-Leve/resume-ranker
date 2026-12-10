import React, { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { ShieldCheck, ArrowRight, Lock, Mail, Eye, EyeOff } from "lucide-react";
import { useAuth } from "./AuthContext";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Badge } from "../../components/ui/badge";
import { useToast } from "../../components/ui/toast";
import { recruiterApi } from "../../lib/api";
import { RecruitAILogo } from "../../components/shared/RecruitAILogo";
import { authenticationErrorMessage, safeInternalDestination } from "./authRedirects";

export const RecruiterLoginPage: React.FC = () => {
  const { loginRecruiter } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const from = safeInternalDestination((location.state as { from?: unknown } | null)?.from, "/recruiter/dashboard");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;

    setLoading(true);
    try {
      await loginRecruiter(email, password);
      const profile = await recruiterApi.getProfile();
      toast({
        title: "Authenticated",
        description: "Welcome to the Recruiter Management Workspace.",
        variant: "default",
      });
      navigate(profile.tenants?.length ? from : "/recruiter/onboarding", { replace: true });
    } catch (err: any) {
      toast({
        title: "Recruiter Sign In Failed",
        description: authenticationErrorMessage(err, "We could not sign you in. Try again."),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-2">
      <aside className="hidden bg-[#0F172A] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Link to="/jobs"><RecruitAILogo inverse /></Link>
        <div className="max-w-md"><p className="text-sm font-medium text-indigo-300">Recruiter workspace</p><h1 className="mt-4 text-4xl font-semibold leading-tight">Make every hiring decision clear and evidence-led.</h1><p className="mt-5 text-base leading-7 text-slate-300">Manage roles, structured screening and human review in one focused workspace.</p></div>
        <div className="flex items-center gap-2 text-sm text-slate-300"><ShieldCheck className="h-4 w-4 text-emerald-400" />Secure, tenant-scoped access</div>
      </aside>
      <main className="flex items-center justify-center p-5 sm:p-10">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="flex justify-center lg:hidden"><RecruitAILogo /></div>
          <div className="flex items-center justify-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Welcome back</h1>
            <Badge className="border-indigo-200 bg-indigo-50 text-indigo-700 text-[10px] uppercase font-bold">
              Recruiter
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">Sign in to your recruitment workspace.</p>
        </div>

        {/* Login Card */}
        <Card className="shadow-md">
          <CardHeader className="border-b pb-4">
            <CardTitle className="text-lg font-semibold">Recruiter sign in</CardTitle>
            <CardDescription>Use the work email associated with your organization.</CardDescription>
          </CardHeader>

          <form onSubmit={handleLogin}>
            <CardContent className="space-y-4 pt-6">
              <div className="space-y-1.5">
                <Label htmlFor="recruiter-email" className="text-xs">
                  Email address
                </Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  <Input
                    id="recruiter-email"
                    type="email"
                    placeholder="name@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={loading}
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="recruiter-pass" className="text-xs">
                    Password
                  </Label>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  <Input
                    id="recruiter-pass"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    disabled={loading}
                    className="pl-9 pr-10"
                  />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground" aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="mt-2 w-full"
              >
                {loading ? "Signing in…" : "Sign in"}
                {!loading && <ArrowRight className="h-4 w-4 ml-2" />}
              </Button>
            </CardContent>

            <CardFooter className="border-t bg-slate-50 p-4 flex flex-col items-center gap-3 text-xs text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>Access is limited to your organization.</span>
              </div>
              <div className="border-t w-full pt-3 text-center">
                <span>Looking for open jobs? </span><Link to="/jobs" className="text-primary hover:underline font-medium">Browse the marketplace</Link><span> or </span><Link to="/candidate/login" className="text-primary hover:underline font-medium">candidate sign in</Link>
              </div>
            </CardFooter>
          </form>
        </Card>
      </div></main>
    </div>
  );
};
