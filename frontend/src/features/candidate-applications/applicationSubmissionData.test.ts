import { describe, expect, it } from "vitest";
import { formatFileSize, isJobAcceptingApplications, isPdfFile } from "./applicationSubmissionData";

describe("candidate application submission data", () => {
  it("accepts PDF MIME types and PDF file names without asserting an unsupported size limit", () => {
    expect(isPdfFile({ type: "application/pdf", name: "resume" } as File)).toBe(true);
    expect(isPdfFile({ type: "", name: "resume.PDF" } as File)).toBe(true);
    expect(isPdfFile({ type: "text/plain", name: "notes.txt" } as File)).toBe(false);
  });

  it("keeps job availability aligned with the public OPEN status", () => {
    expect(isJobAcceptingApplications("OPEN")).toBe(true);
    expect(isJobAcceptingApplications("CLOSED")).toBe(false);
    expect(formatFileSize(1536)).toBe("1.5 KB");
  });
});
