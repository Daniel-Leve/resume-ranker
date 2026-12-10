import type { Job, TenantMember } from "../../types";

export const activeJobCount = (jobs: Job[]) => jobs.filter((job) => job.status === "OPEN" || job.status === "ACTIVE").length;
export const administratorCount = (members: TenantMember[]) => members.filter((member) => member.role === "ADMIN").length;
export const memberLabel = (userSub: string, isCurrent: boolean) => isCurrent ? "Your account" : "Team member";
export const abbreviatedIdentifier = (userSub: string) => userSub.length <= 18 ? userSub : `${userSub.slice(0, 8)}…${userSub.slice(-6)}`;
