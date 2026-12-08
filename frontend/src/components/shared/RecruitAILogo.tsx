import React from "react";
import { Building2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const RecruitAILogo: React.FC<{ className?: string; inverse?: boolean; subtitle?: string }> = ({ className, inverse = false, subtitle }) => (
  <span className={cn("flex items-center gap-2.5", inverse ? "text-white" : "text-foreground", className)}>
    <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-600 text-white shadow-sm"><Building2 className="h-5 w-5" aria-hidden="true" /></span>
    <span><span className="block text-lg font-semibold tracking-tight">RecruitAI</span>{subtitle && <span className={cn("block text-xs font-medium", inverse ? "text-slate-400" : "text-muted-foreground")}>{subtitle}</span>}</span>
  </span>
);
