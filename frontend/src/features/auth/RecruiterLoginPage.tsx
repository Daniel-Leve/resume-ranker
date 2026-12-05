import React, { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { ShieldCheck, ArrowRight, Lock, Mail, Building2, Sparkles } from "lucide-react";
import { useAuth } from "./AuthContext";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Badge } from "../../components/ui/badge";
import { useToast } from "../../components/ui/toast";
import { recruiterApi } from "../../lib/api";

export const RecruiterLoginPage: React.FC = () => {
  const { loginRecruiter } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const from = (location.state as any)?.from?.pathname || "/recruiter/dashboard";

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
        description: err.message || "Invalid credentials. Please verify your email and password.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-500/25 mb-1">
            <Building2 className="h-6 w-6" />
          </div>
          <div className="flex items-center justify-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-white">
              RecruitAI Enterprise
            </h1>
            <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30 text-[10px] uppercase font-bold">
              Recruiter
            </Badge>
          </div>
          <p className="text-xs text-slate-400">
            Sign in with authorized tenant credentials to manage requisitions and screenings
          </p>
        </div>

        {/* Login Card */}
        <Card className="border-slate-800 bg-slate-900 text-white shadow-2xl">
          <CardHeader className="border-b border-slate-800/80 pb-4">
            <CardTitle className="text-lg font-semibold text-white">
              Recruiter Workspace Sign In
            </CardTitle>
            <CardDescription className="text-xs text-slate-400">
              Multi-tenant access authenticated directly via Amazon Cognito
            </CardDescription>
          </CardHeader>

          <form onSubmit={handleLogin}>
            <CardContent className="space-y-4 pt-6">
              <div className="space-y-1.5">
                <Label htmlFor="recruiter-email" className="text-slate-300 text-xs">
                  Work Email Address
                </Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  <Input
                    id="recruiter-email"
                    type="email"
                    placeholder="recruiter@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={loading}
                    className="pl-9 bg-slate-950 border-slate-800 text-white placeholder:text-slate-600 focus:border-indigo-500 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="recruiter-pass" className="text-slate-300 text-xs">
                    Password
                  </Label>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  <Input
                    id="recruiter-pass"
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    disabled={loading}
                    className="pl-9 bg-slate-950 border-slate-800 text-white placeholder:text-slate-600 focus:border-indigo-500 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-2.5 mt-2"
              >
                {loading ? "Authenticating..." : "Sign In to Recruiter Workspace"}
                {!loading && <ArrowRight className="h-4 w-4 ml-2" />}
              </Button>
            </CardContent>

            <CardFooter className="border-t border-slate-800/80 bg-slate-950/60 p-4 flex flex-col items-center gap-3 text-xs text-slate-400">
              <div className="flex items-center gap-1.5 text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                <span>Isolated tenant isolation with encrypted JWT tokens</span>
              </div>
              <div className="border-t border-slate-800 w-full pt-3 text-center">
                <span>Looking for open jobs? </span>
                <Link to="/jobs" className="text-indigo-400 hover:text-indigo-300 font-medium">
                  Go to Candidate Job Portal →
                </Link>
              </div>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
};
