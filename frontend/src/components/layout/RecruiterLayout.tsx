import React from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Sparkles,
  LayoutDashboard,
  Briefcase,
  Users,
  Settings,
  LogOut,
  ChevronRight,
  ShieldCheck,
  PlusCircle,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { Button } from "@/components/ui/button";

export const RecruiterLayout: React.FC = () => {
  const { recruiter, logoutRecruiter } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const navItems = [
    { label: "Dashboard", href: "/recruiter/dashboard", icon: LayoutDashboard },
    { label: "Job Postings", href: "/recruiter/jobs", icon: Briefcase },
    { label: "Team & Settings", href: "/recruiter/settings", icon: Settings },
  ];

  return (
    <div className="min-h-screen flex bg-slate-900 text-slate-100">
      {/* Sidebar Navigation */}
      <aside className="w-64 border-r border-slate-800 bg-slate-950 flex flex-col justify-between shrink-0">
        <div className="p-6 space-y-6">
          <Link to="/recruiter/dashboard" className="flex items-center gap-2.5 font-extrabold text-lg text-white">
            <div className="h-8 w-8 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md">
              <Sparkles className="h-4 w-4" />
            </div>
            <span>Recruit<span className="text-blue-500">AI</span></span>
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-blue-950 text-blue-400 border border-blue-900">
              Workspace
            </span>
          </Link>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                    isActive
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-400 hover:text-white hover:bg-slate-900"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </div>
                  {isActive && <ChevronRight className="h-3.5 w-3.5 text-blue-200" />}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Footer User Info */}
        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">{recruiter?.name || "Recruiter"}</p>
              <p className="text-[10px] text-slate-400 truncate">{recruiter?.email}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={logoutRecruiter}
              className="h-8 w-8 text-slate-400 hover:text-rose-400 hover:bg-slate-900"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>

          <Link to="/jobs" target="_blank" className="block">
            <p className="text-[11px] text-blue-400 hover:underline flex items-center gap-1 font-medium">
              View Public Marketplace →
            </p>
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-slate-950/40">
        <header className="h-16 border-b border-slate-800/80 px-8 flex items-center justify-between bg-slate-950/80 backdrop-blur">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
            <span>Workspace</span>
            <span>/</span>
            <span className="text-slate-200 font-bold capitalize">
              {location.pathname.split("/").filter(Boolean)[1] || "Overview"}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link to="/recruiter/jobs/new">
              <Button size="sm" variant="gradient" className="gap-1.5 text-xs font-bold">
                <PlusCircle className="h-3.5 w-3.5" />
                Post Requisition
              </Button>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-8 overflow-y-auto">
          <div className="max-w-6xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
