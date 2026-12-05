import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Search, Briefcase, MapPin, Building, Calendar, ArrowRight, CheckCircle2 } from "lucide-react";
import { marketplaceApi } from "../../lib/api";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Badge } from "../../components/ui/badge";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "../../components/ui/card";
import { LoadingSpinner } from "../../components/shared/LoadingSpinner";
import { EmptyState } from "../../components/shared/EmptyState";
import { formatDate } from "../../lib/utils";

export const JobMarketplacePage: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const navigate = useNavigate();

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDebouncedQuery(searchTerm.trim());
  };

  const { data: jobs = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["public-jobs", debouncedQuery],
    queryFn: () => marketplaceApi.getPublicJobs(debouncedQuery),
    staleTime: 60 * 1000,
  });

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-8 py-12 text-white shadow-xl border border-slate-800">
        <div className="relative z-10 max-w-2xl space-y-4">
          <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30 font-medium px-3 py-1">
            Verified Opportunities
          </Badge>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Find your next career move powered by AI matching.
          </h1>
          <p className="text-slate-300 text-base sm:text-lg">
            Browse requisitions from leading teams. Get transparent, evidence-grounded feedback on every submission.
          </p>

          <form onSubmit={handleSearchSubmit} className="pt-2 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
              <Input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by job title, skills, or role..."
                className="pl-11 h-12 bg-white/10 border-white/20 text-white placeholder:text-slate-400 focus-visible:ring-indigo-400 focus-visible:border-indigo-400"
              />
            </div>
            <Button type="submit" size="lg" className="h-12 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-6 shadow-md">
              Search Jobs
            </Button>
          </form>
        </div>
      </div>

      {/* Jobs Listing Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Open Requisitions</h2>
          <p className="text-sm text-slate-500 mt-1">
            Showing {jobs.length} {jobs.length === 1 ? "position" : "positions"} open for applications
          </p>
        </div>
        {debouncedQuery && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearchTerm("");
              setDebouncedQuery("");
            }}
            className="text-xs text-indigo-600 hover:text-indigo-700"
          >
            Clear Search
          </Button>
        )}
      </div>

      {/* Job Cards */}
      {isLoading ? (
        <div className="py-20 flex justify-center">
          <LoadingSpinner size="lg" text="Loading opportunities..." />
        </div>
      ) : isError ? (
        <EmptyState
          title="Could not load jobs"
          description="There was an error communicating with the job marketplace. Please try again."
          actionLabel="Retry"
          onAction={() => refetch()}
        />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No open positions match your search"
          description={
            debouncedQuery
              ? `No jobs found matching "${debouncedQuery}". Try refining your keywords.`
              : "Check back soon as hiring managers post new requisitions."
          }
          actionLabel={debouncedQuery ? "View All Jobs" : undefined}
          onAction={debouncedQuery ? () => { setSearchTerm(""); setDebouncedQuery(""); } : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {jobs.map((job) => (
            <Card
              key={job.job_id}
              className="flex flex-col hover:shadow-lg transition-all duration-200 border-slate-200/80 hover:border-indigo-300 group"
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <CardTitle className="text-xl font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
                      {job.title}
                    </CardTitle>
                    <div className="flex flex-wrap items-center gap-3 mt-2 text-sm text-slate-500">
                      <span className="flex items-center gap-1.5 font-medium text-slate-700">
                        <Building className="h-4 w-4 text-slate-400" />
                        {job.tenant_id ? "Verified Tenant" : "Direct Hire"}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 text-slate-400" />
                        {job.location || "Location not provided"}
                      </span>
                      {job.created_at && (
                        <span className="flex items-center gap-1.5 text-xs text-slate-400">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatDate(job.created_at)}
                        </span>
                      )}
                    </div>
                  </div>
                  <Badge variant={job.status === "ACTIVE" ? "success" : "secondary"} className="shrink-0">
                    {job.status === "ACTIVE" ? "Active" : job.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="flex-1 pb-4">
                <p className="text-sm text-slate-600 line-clamp-3 leading-relaxed">
                  {job.description || "No job description provided."}
                </p>
                {job.rubric_status === "APPROVED" && (
                  <div className="mt-3 flex items-center gap-1.5 text-xs text-teal-700 bg-teal-50 px-2.5 py-1 rounded-md w-fit">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>AI Evaluation Rubric Active</span>
                  </div>
                )}
              </CardContent>
              <CardFooter className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <Link
                  to={`/jobs/${job.job_id}`}
                  className="text-sm font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1.5"
                >
                  View Requirements
                </Link>
                <Button
                  size="sm"
                  onClick={() => navigate(`/jobs/${job.job_id}/apply`)}
                  className="bg-slate-900 hover:bg-indigo-600 text-white font-medium transition-colors"
                >
                  Apply Now
                  <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
