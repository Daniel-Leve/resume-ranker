import React, { useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { LogOut, Menu, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { Button } from "@/components/ui/button";
import { RecruitAILogo } from "@/components/shared/RecruitAILogo";

export const CandidateLayout: React.FC = () => {
  const { candidate, logoutCandidate } = useAuth();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const close = () => setMenuOpen(false);
  const authRoute = location.pathname.startsWith("/candidate/login") || location.pathname.startsWith("/candidate/signup") || location.pathname.startsWith("/candidate/forgot-password");
  const links = <>
    <Link to="/jobs" onClick={close} className={`rounded-md px-3 py-2 text-sm font-medium ${location.pathname.startsWith("/jobs") ? "bg-indigo-50 text-indigo-700" : "text-muted-foreground hover:text-foreground"}`}>Browse jobs</Link>
    {candidate && <Link to="/candidate/dashboard" onClick={close} className={`rounded-md px-3 py-2 text-sm font-medium ${location.pathname.startsWith("/candidate/dashboard") ? "bg-indigo-50 text-indigo-700" : "text-muted-foreground hover:text-foreground"}`}>My applications</Link>}
  </>;
  return <div className="flex min-h-screen flex-col bg-background">
    <header className="sticky top-0 z-30 border-b border-border bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/jobs"><RecruitAILogo subtitle="Candidate portal" /></Link>
        <nav className="hidden items-center gap-1 md:flex">{links}</nav>
        <div className="hidden items-center gap-2 md:flex">{candidate ? <><span className="max-w-32 truncate text-sm text-muted-foreground">{candidate.name}</span><Button variant="ghost" size="icon" onClick={logoutCandidate} aria-label="Sign out"><LogOut className="h-4 w-4" /></Button></> : <><Link to="/recruiter/login" className="mr-1 text-sm font-medium text-muted-foreground hover:text-foreground">For employers</Link><Link to="/candidate/login"><Button variant="ghost" size="sm">Sign in</Button></Link><Link to="/candidate/signup"><Button size="sm">Create account</Button></Link></>}</div>
        <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle navigation">{menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</Button>
      </div>
      {menuOpen && <div className="border-t border-border bg-white px-4 py-3 md:hidden"><nav className="flex flex-col">{links}</nav><div className="mt-3 border-t pt-3">{candidate ? <Button variant="ghost" onClick={logoutCandidate} className="w-full justify-start"><LogOut className="mr-2 h-4 w-4" />Sign out</Button> : <div className="grid grid-cols-2 gap-2"><Link to="/candidate/login" onClick={close}><Button variant="outline" className="w-full">Sign in</Button></Link><Link to="/candidate/signup" onClick={close}><Button className="w-full">Create account</Button></Link><Link to="/recruiter/login" onClick={close} className="col-span-2 text-center text-sm font-medium text-muted-foreground hover:text-foreground">For employers</Link></div>}</div></div>}
    </header>
    <main className={authRoute ? "flex-1 lg:grid lg:grid-cols-2" : "flex-1 px-4 py-8 sm:px-6 lg:px-8"}>{authRoute ? <><aside className="hidden bg-[#0F172A] p-12 text-white lg:flex lg:flex-col lg:justify-center"><div className="max-w-md"><RecruitAILogo inverse subtitle="Candidate portal" /><p className="mt-12 text-sm font-medium text-indigo-300">Your application journey</p><h1 className="mt-4 text-4xl font-semibold leading-tight">Find the right role. Follow every step with clarity.</h1><p className="mt-5 text-base leading-7 text-slate-300">Browse open positions, submit your resume and return to see your application’s real processing status.</p></div></aside><div className="flex items-center justify-center px-4 py-10 sm:px-10"><div className="w-full max-w-md"><Outlet /></div></div></> : <div className="mx-auto w-full max-w-[1240px]"><Outlet /></div>}</main>
    <footer className="border-t border-border bg-white px-4 py-5 text-center text-xs text-muted-foreground">RecruitAI · Evidence-driven recruitment</footer>
  </div>;
};
