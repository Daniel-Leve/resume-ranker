import { describe, it, expect, beforeEach } from "vitest";
import {
  getRecruiterToken,
  getCandidateToken,
  signOutRecruiter,
  signOutCandidate,
  isTokenValid,
} from "./cognito";

describe("Cognito Authentication & Role Isolation", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("stores and retrieves recruiter and candidate tokens in completely isolated storage keys", () => {
    localStorage.setItem("recruitai_recruiter_id_token", "recruiter.jwt.token");
    localStorage.setItem("recruitai_candidate_id_token", "candidate.jwt.token");

    expect(getRecruiterToken()).toBe("recruiter.jwt.token");
    expect(getCandidateToken()).toBe("candidate.jwt.token");

    // Signing out candidate leaves recruiter session untouched
    signOutCandidate();
    expect(getCandidateToken()).toBeNull();
    expect(getRecruiterToken()).toBe("recruiter.jwt.token");

    // Signing out recruiter clears recruiter session
    signOutRecruiter();
    expect(getRecruiterToken()).toBeNull();
  });

  it("validates token expiration correctly", () => {
    // Unexpired token: exp in future
    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const validPayload = btoa(JSON.stringify({ exp: futureExp, sub: "user-123" }));
    const validToken = `header.${validPayload}.signature`;

    expect(isTokenValid(validToken)).toBe(true);

    // Expired token: exp in past
    const pastExp = Math.floor(Date.now() / 1000) - 3600;
    const expiredPayload = btoa(JSON.stringify({ exp: pastExp, sub: "user-123" }));
    const expiredToken = `header.${expiredPayload}.signature`;

    expect(isTokenValid(expiredToken)).toBe(false);

    // Malformed token
    expect(isTokenValid("not-a-jwt")).toBe(false);
    expect(isTokenValid("")).toBe(false);
  });
});
