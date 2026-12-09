import React, { useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { BriefcaseBusiness, ChevronRight, LayoutDashboard, LogOut, Menu, Plus, Settings, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { Button } from "@/components/ui/button";
import { RecruitAILogo } from "@/components/shared/RecruitAILogo";

const navigation = [
  { label: "Overview", href: "/recruiter/dashboard", icon: LayoutDashboard },
  { label: "Job openings", href: "/recruiter/jobs", icon: BriefcaseBusiness },
  { label: "Organization", href: "/recruiter/settings", icon: Settings },
];

const pageName = (pathname: string) => {
  if (pathname.includes("/review-queue")) return "Review queue";
  if (pathname.includes("/candidates")) return "Candidates";
  if (pathname.includes("/rubric")) return "Rubric";
  if (pathname.includes("/jobs/new")) return "New job";
  return navigation.find((item) => pathname.startsWith(item.href))?.label ?? "Workspace";
};

export const RecruiterLayout: React.FC = () => {
  const { recruiter, logoutRecruiter } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeMobile = () => setMobileOpen(false);
  const pageHasCreateAction = ["/recruiter/dashboard", "/recruiter/jobs", "/recruiter/jobs/new"].includes(location.pathname);

  const sidebar = (
    <aside className="flex h-full w-60 flex-col bg-[#101827] text-slate-300">
      <div className="border-b border-slate-700/70 px-5 py-5">
        <Link to="/recruiter/dashboard" onClick={closeMobile}><RecruitAILogo inverse /></Link>
        <p className="mt-4 text-xs font-medium uppercase tracking-[0.16em] text-slate-500">Recruiter workspace</p>
      </div>
      <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Recruiter navigation">
        {navigation.map(({ label, href, icon: Icon }) => {
          const active = location.pathname.startsWith(href);
          return <Link key={href} to={href} onClick={closeMobile} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${active ? "bg-indigo-500 text-white shadow-sm" : "text-slate-300 hover:bg-slate-800 hover:text-white"}`}>
            <Icon className="h-4 w-4" aria-hidden="true" />{label}
          </Link>;
        })}
      </nav>
      <div className="border-t border-slate-700/70 p-4">
        <p className="truncate text-sm font-medium text-white">{recruiter?.name || "Recruiter"}</p>
        <p className="mt-0.5 truncate text-xs text-slate-400">{recruiter?.email || "Signed-in account"}</p>
        <div className="mt-4 flex gap-2">
          <Link className="flex-1" to="/jobs" target="_blank"><Button variant="ghost" className="w-full justify-start px-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white">View marketplace</Button></Link>
          <Button variant="ghost" size="icon" onClick={logoutRecruiter} className="text-slate-300 hover:bg-slate-800 hover:text-white" aria-label="Sign out"><LogOut className="h-4 w-4" /></Button>
        </div>
      </div>
    </aside>
  );

  return <div className="min-h-screen bg-background lg:flex">
    <div className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-60">{sidebar}</div>
    {mobileOpen && <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Recruiter navigation"><button aria-label="Close navigation" className="absolute inset-0 bg-slate-950/40" onClick={closeMobile} /><div className="relative h-full shadow-2xl">{sidebar}<Button variant="ghost" size="icon" onClick={closeMobile} className="absolute right-3 top-3 text-slate-300 hover:bg-slate-800 hover:text-white" aria-label="Close navigation"><X className="h-5 w-5" /></Button></div></div>}
    <div className="min-w-0 flex-1 lg:pl-60">
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3"><Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu className="h-5 w-5" /></Button><div className="flex min-w-0 items-center gap-2 text-sm"><span className="hidden text-muted-foreground sm:inline">Workspace</span><ChevronRight className="hidden h-4 w-4 text-muted-foreground sm:block" /><span className="truncate font-medium text-foreground">{pageName(location.pathname)}</span></div></div>
        {!pageHasCreateAction && <Button size="sm" onClick={() => navigate("/recruiter/jobs/new")}><Plus className="mr-1.5 h-4 w-4" />New job</Button>}
      </header>
      <main className="p-4 sm:p-6 lg:p-8"><Outlet /></main>
    </div>
  </div>;
};
