import { describe, expect, it } from "vitest";
import { applyMarkdownFormat } from "./jobDescriptionEditor";

describe("job description Markdown editor", () => {
  it("wraps a selected phrase in bold Markdown", () => {
    expect(applyMarkdownFormat("Cloud engineer", 0, 5, "bold")).toMatchObject({ value: "**Cloud** engineer", selectionStart: 2, selectionEnd: 7 });
  });

  it("formats every selected line as a bullet list", () => {
    expect(applyMarkdownFormat("AWS\nTerraform", 0, 13, "bulletList")).toMatchObject({ value: "- AWS\n- Terraform" });
  });

  it("toggles a heading on the active line", () => {
    expect(applyMarkdownFormat("Role overview", 0, 13, "heading")).toMatchObject({ value: "## Role overview" });
  });
});
