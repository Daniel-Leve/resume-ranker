import React from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { Sparkles, Compass, Briefcase, User, LogOut, ShieldCheck } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { Button } from "@/components/ui/button";

export const CandidateLayout: React.FC = () => {
  const { candidate, logoutCandidate } = useAuth();
  const location = useLocation();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-foreground font-sans antialiased">
      {/* Modern Candidate Navbar */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-white/90 dark:bg-slate-950/90 backdrop-blur-md px-4 sm:px-8">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4">
          <Link to="/jobs" className="flex items-center gap-2.5 font-extrabold text-lg tracking-tight text-foreground">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-violet-600 shadow-md shadow-blue-500/20 text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <span>Recruit<span className="text-blue-600 dark:text-blue-400">AI</span></span>
            <span className="hidden sm:inline-flex items-center gap-1 ml-2 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/60">
              <ShieldCheck className="h-3 w-3" />
              Candidate Portal
            </span>
          </Link>

          {/* Navigation Links */}
          <nav className="flex items-center gap-3">
            <Link to="/jobs">
              <Button
                variant={location.pathname === "/jobs" ? "secondary" : "ghost"}
                size="sm"
                className="text-xs font-bold gap-1.5"
              >
                <Briefcase className="h-3.5 w-3.5" />
                Browse Jobs
              </Button>
            </Link>

            {candidate ? (
              <div className="flex items-center gap-2">
                <Link to="/candidate/dashboard">
                  <Button
                    variant={location.pathname.startsWith("/candidate/dashboard") ? "default" : "outline"}
                    size="sm"
                    className="text-xs font-bold gap-1.5"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    My Applications
                  </Button>
                </Link>

                <div className="flex items-center gap-2 pl-2 border-l">
                  <span className="text-xs font-bold text-foreground hidden md:inline truncate max-w-[120px]">
                    {candidate.name}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={logoutCandidate}
                    title="Sign Out"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                  >
                    <LogOut className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/candidate/login">
                  <Button variant="outline" size="sm" className="text-xs font-bold">
                    Sign In
                  </Button>
                </Link>
                <Link to="/candidate/signup">
                  <Button variant="default" size="sm" className="text-xs font-bold">
                    Create Account
                  </Button>
                </Link>
                <Link to="/recruiter/login" className="hidden sm:inline-block pl-2 border-l text-xs text-muted-foreground hover:text-foreground">
                  Recruiter Workspace →
                </Link>
              </div>
            )}
          </nav>
        </div>
      </header>

      {/* Main Body */}
      <main className="flex-1 p-4 sm:p-6 md:p-10 flex justify-center items-start">
        <div className="w-full max-w-5xl">
          <Outlet />
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-white/60 dark:bg-slate-950/60 py-6 px-4 text-center text-xs text-muted-foreground">
        <div className="mx-auto max-w-5xl flex flex-col sm:flex-row items-center justify-between gap-3">
          <p>© {new Date().getFullYear()} RecruitAI Platform. Autonomous candidate screening & transparent evaluation.</p>
          <div className="flex items-center gap-4 font-medium text-xs">
            <Link to="/jobs" className="hover:text-foreground transition-colors">Job Marketplace</Link>
            <span>•</span>
            <Link to="/recruiter/login" className="hover:text-foreground transition-colors">Recruiter Login</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
