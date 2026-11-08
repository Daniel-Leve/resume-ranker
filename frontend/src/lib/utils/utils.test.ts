import { describe, it, expect } from "vitest";
import { cn, formatDate } from "./index";

describe("Utils", () => {
  describe("cn helper", () => {
    it("merges tailwind class names properly", () => {
      const result = cn("px-2 py-1", "bg-blue-500", { "text-white": true, "opacity-50": false });
      expect(result).toContain("px-2");
      expect(result).toContain("py-1");
      expect(result).toContain("bg-blue-500");
      expect(result).toContain("text-white");
      expect(result).not.toContain("opacity-50");
    });

    it("resolves conflicting tailwind classes", () => {
      const result = cn("p-4", "p-2");
      expect(result).toBe("p-2");
    });
  });

  describe("formatDate helper", () => {
    it("formats standard ISO date string", () => {
      const formatted = formatDate("2026-10-24T10:00:00Z");
      expect(formatted).toMatch(/2026|Oct|24/);
    });

    it("handles falsy date input gracefully", () => {
      expect(formatDate("")).toBe("N/A");
    });
  });
});
