import type { Job } from "../../types";

export type JobFilter = "ALL" | "OPEN" | "CLOSED" | "ARCHIVED";
export type JobSort = "NEWEST" | "OLDEST" | "TITLE_ASC" | "TITLE_DESC";

export function isOpenJob(job: Job) {
  return job.status === "OPEN" || job.status === "ACTIVE";
}

export function getJobMetrics(jobs: Job[]) {
  const hasAllApplicationCounts = jobs.every((job) => typeof job.application_count === "number");
  return {
    total: jobs.length,
    open: jobs.filter(isOpenJob).length,
    closed: jobs.filter((job) => job.status === "CLOSED").length,
    applicationTotal: hasAllApplicationCounts
      ? jobs.reduce((total, job) => total + (job.application_count ?? 0), 0)
      : undefined,
  };
}

function createdAtValue(job: Job) {
  const value = job.created_at ? Date.parse(job.created_at) : Number.NaN;
  return Number.isNaN(value) ? 0 : value;
}

export function filterAndSortJobs(jobs: Job[], search: string, filter: JobFilter, sort: JobSort) {
  const normalizedSearch = search.trim().toLocaleLowerCase();
  return [...jobs]
    .filter((job) => {
      if (filter === "OPEN" && !isOpenJob(job)) return false;
      if (filter !== "ALL" && filter !== "OPEN" && job.status !== filter) return false;
      return !normalizedSearch || job.title.toLocaleLowerCase().includes(normalizedSearch);
    })
    .sort((left, right) => {
      if (sort === "TITLE_ASC") return left.title.localeCompare(right.title);
      if (sort === "TITLE_DESC") return right.title.localeCompare(left.title);
      return sort === "OLDEST"
        ? createdAtValue(left) - createdAtValue(right)
        : createdAtValue(right) - createdAtValue(left);
    });
}
