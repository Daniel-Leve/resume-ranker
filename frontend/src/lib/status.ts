export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

export interface StatusPresentation { label: string; tone: StatusTone; }

const values: Record<string, StatusPresentation> = {
  OPEN: { label: "Open", tone: "success" },
  ACTIVE: { label: "Active", tone: "success" },
  ARCHIVED: { label: "Archived", tone: "neutral" },
  CLOSED: { label: "Closed", tone: "neutral" },
  INDEXED: { label: "Ready for screening", tone: "success" },
  NOT_STARTED: { label: "Not started", tone: "neutral" },
  QUEUED: { label: "Queued", tone: "info" },
  RUNNING: { label: "In progress", tone: "info" },
  COMPLETED: { label: "Completed", tone: "success" },
  FAILED: { label: "Failed", tone: "danger" },
  PENDING: { label: "Pending", tone: "warning" },
  APPROVED: { label: "Approved", tone: "success" },
  DRAFT: { label: "Draft", tone: "warning" },
};

/** Presents only a supplied backend lifecycle value; it never creates a score or decision. */
export function presentStatus(value?: string | null): StatusPresentation {
  if (!value) return { label: "Not provided", tone: "neutral" };
  const humanized = value.split("_").join(" ").toLowerCase();
  return values[value] ?? { label: humanized.charAt(0).toUpperCase() + humanized.slice(1), tone: "neutral" };
}
