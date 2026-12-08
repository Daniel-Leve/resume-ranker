import React, { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { forgotPassword, confirmForgotPassword } from "@/lib/auth/cognito";
import { RecruitAILogo } from "@/components/shared/RecruitAILogo";

export const CandidateLoginPage: React.FC = () => {
  const { loginCandidate } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Return to intended location if applying, else /candidate/dashboard
  const from = (location.state as any)?.from?.pathname || "/candidate/dashboard";

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;

    setLoading(true);
    try {
      await loginCandidate(email, password);
      toast({ title: "Welcome back!", description: "Signed in to your candidate account.", variant: "success" });
      navigate(from, { replace: true });
    } catch (err: any) {
      toast({
        title: "Sign in failed",
        description: err.message || "Invalid credentials. Please verify your email and password.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto space-y-6 py-8 animate-in fade-in-50 duration-300">
      <div className="text-center space-y-2">
        <div className="flex justify-center"><RecruitAILogo /></div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
          Welcome back
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Sign in to manage your applications and updates.
        </p>
      </div>

      <Card className="shadow-xl rounded-2xl border-border bg-white dark:bg-slate-900">
        <CardContent className="pt-6">
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email Address</Label>
              <div className="relative">
                <Input
                  id="email"
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={loading}
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link
                  to="/candidate/forgot-password"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative"><Input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
                autoComplete="current-password"
              /><button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground" aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              variant="gradient"
              className="w-full font-bold py-5 text-sm gap-2 mt-2"
            >
              {loading ? "Signing in…" : "Sign in"}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </Button>
          </form>
        </CardContent>

        <CardFooter className="border-t bg-muted/30 rounded-b-2xl px-6 py-4 flex items-center justify-between text-xs text-muted-foreground">
          <span>Don't have an account?</span>
          <Link to="/candidate/signup" className="font-bold text-primary hover:underline">
            Create account →
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
};

export const CandidateSignUpPage: React.FC = () => {
  const { registerCandidate, verifyCandidateEmail } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [step, setStep] = useState<"register" | "verify">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !password) return;

    setLoading(true);
    try {
      await registerCandidate(email, password, name);
      toast({
        title: "Verification Code Sent",
        description: `Check your inbox at ${email} for the 6-digit confirmation code.`,
        variant: "success",
      });
      setStep("verify");
    } catch (err: any) {
      toast({
        title: "Registration Error",
        description: err.message || "Failed to create candidate account.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code) return;

    setLoading(true);
    try {
      await verifyCandidateEmail(email, code);
      toast({
        title: "Account Confirmed!",
        description: "Your candidate account is verified. You can now log in.",
        variant: "success",
      });
      navigate("/candidate/login");
    } catch (err: any) {
      toast({
        title: "Verification Failed",
        description: err.message || "Invalid confirmation code.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto space-y-6 py-8 animate-in fade-in-50 duration-300">
      <div className="text-center space-y-2">
        <div className="flex justify-center"><RecruitAILogo /></div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
          {step === "register" ? "Create your account" : "Verify your email"}
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground">
          {step === "register"
            ? "Apply to roles and follow your applications in one place."
            : `Enter the code sent to ${email}`}
        </p>
      </div>

      <Card className="shadow-xl rounded-2xl border-border bg-white dark:bg-slate-900">
        <CardContent className="pt-6">
          {step === "register" ? (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="name">Full Name</Label>
                <Input
                  id="name"
                  placeholder="Jane Candidate"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="signup-email">Email Address</Label>
                <Input
                  id="signup-email"
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="signup-pass">Password</Label>
                <Input
                  id="signup-pass"
                  type="password"
                  placeholder="Min 8 chars, 1 uppercase, 1 number"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>

              <Button
                type="submit"
                disabled={loading}
                variant="gradient"
                className="w-full font-bold py-5 text-sm gap-2 mt-2"
              >
                {loading ? "Creating Account..." : "Create Candidate Account"}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerify} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="code">Confirmation Code</Label>
                <Input
                  id="code"
                  placeholder="123456"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  required
                  disabled={loading}
                  className="font-mono text-center tracking-widest text-lg font-bold"
                  autoFocus
                />
              </div>

              <Button
                type="submit"
                disabled={loading}
                variant="gradient"
                className="w-full font-bold py-5 text-sm gap-2 mt-2"
              >
                {loading ? "Verifying..." : "Confirm & Complete Sign Up"}
              </Button>
            </form>
          )}
        </CardContent>

        <CardFooter className="border-t bg-muted/30 rounded-b-2xl px-6 py-4 flex items-center justify-between text-xs text-muted-foreground">
          <span>Already registered?</span>
          <Link to="/candidate/login" className="font-bold text-primary hover:underline">
            Sign in →
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
};

export const CandidateForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [step, setStep] = useState<"request" | "confirm">("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    setLoading(true);
    try {
      await forgotPassword(email);
      toast({
        title: "Reset Code Dispatched",
        description: `Check your inbox at ${email} for your password recovery code.`,
        variant: "success",
      });
      setStep("confirm");
    } catch (err: any) {
      toast({
        title: "Reset Request Failed",
        description: err.message || "Failed to initiate password reset.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code || !newPassword) return;

    setLoading(true);
    try {
      await confirmForgotPassword(email, code, newPassword);
      toast({
        title: "Password Updated",
        description: "Your password has been changed. You can now sign in.",
        variant: "success",
      });
      navigate("/candidate/login");
    } catch (err: any) {
      toast({
        title: "Password Reset Failed",
        description: err.message || "Invalid reset code.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto space-y-6 py-8 animate-in fade-in-50 duration-300">
      <div className="text-center space-y-2">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
          Reset Password
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground">
          {step === "request"
            ? "Enter your email to receive a password reset code"
            : "Enter the code sent to your email and your new password"}
        </p>
      </div>

      <Card className="shadow-xl rounded-2xl border-border bg-white dark:bg-slate-900">
        <CardContent className="pt-6">
          {step === "request" ? (
            <form onSubmit={handleRequest} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="reset-email">Email Address</Label>
                <Input
                  id="reset-email"
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>

              <Button
                type="submit"
                disabled={loading}
                variant="gradient"
                className="w-full font-bold py-5 text-sm gap-2"
              >
                {loading ? "Sending Code..." : "Send Reset Code"}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleConfirm} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="reset-code">Confirmation Code</Label>
                <Input
                  id="reset-code"
                  placeholder="123456"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  required
                  disabled={loading}
                  className="font-mono text-center tracking-widest font-bold"
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-pass">New Password</Label>
                <Input
                  id="new-pass"
                  type="password"
                  placeholder="Min 8 chars, 1 uppercase, 1 number"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>

              <Button
                type="submit"
                disabled={loading}
                variant="gradient"
                className="w-full font-bold py-5 text-sm gap-2"
              >
                {loading ? "Updating..." : "Reset Password"}
              </Button>
            </form>
          )}
        </CardContent>

        <CardFooter className="border-t bg-muted/30 rounded-b-2xl px-6 py-4 flex items-center justify-between text-xs text-muted-foreground">
          <Link to="/candidate/login" className="font-bold text-primary hover:underline">
            ← Back to Sign In
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
};
