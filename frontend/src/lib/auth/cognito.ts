import { CONFIG } from "../config";

export interface CognitoTokens {
  idToken: string;
  accessToken: string;
  refreshToken?: string;
}

export interface AuthUser {
  id: string;          // Cognito sub
  sub: string;         // Cognito sub alias
  email: string;
  name: string;
  role: "RECRUITER" | "CANDIDATE";
  tenantId?: string;
  tenantName?: string;
  tenantRole?: "ADMIN" | "MEMBER";
}

export type AuthPortal = "recruiter" | "candidate";

const RECRUITER_ID_KEY = "recruitai_recruiter_id_token";
const RECRUITER_ACCESS_KEY = "recruitai_recruiter_access_token";
const RECRUITER_REFRESH_KEY = "recruitai_recruiter_refresh_token";
const RECRUITER_USER_KEY = "recruitai_recruiter_user";

const CANDIDATE_ID_KEY = "recruitai_candidate_id_token";
const CANDIDATE_ACCESS_KEY = "recruitai_candidate_access_token";
const CANDIDATE_REFRESH_KEY = "recruitai_candidate_refresh_token";
const CANDIDATE_USER_KEY = "recruitai_candidate_user";

const COGNITO_URL = `https://cognito-idp.${CONFIG.COGNITO_REGION}.amazonaws.com/`;

function parseJwt(token: string): Record<string, any> | null {
  try {
    const base64Url = token.split(".")[1];
    if (!base64Url) return null;
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

async function cognitoRequest(operation: string, payload: Record<string, any>): Promise<any> {
  const response = await fetch(COGNITO_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-amz-json-1.1",
      "X-Amz-Target": `AWSCognitoIdentityProviderService.${operation}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const msg = data.message || data.__type || "Cognito authentication request failed";
    throw new Error(msg);
  }
  return data;
}

// ----------------- Recruiter Auth -----------------

export async function signInRecruiter(email: string, pass: string): Promise<AuthUser> {
  const result = await cognitoRequest("InitiateAuth", {
    AuthFlow: "USER_PASSWORD_AUTH",
    ClientId: CONFIG.COGNITO_CLIENT_ID,
    AuthParameters: {
      USERNAME: email.trim(),
      PASSWORD: pass,
    },
  });

  const authResult = result.AuthenticationResult;
  if (!authResult?.IdToken) throw new Error("Invalid response from authentication server");

  const payload = parseJwt(authResult.IdToken);
  const userSub = payload?.sub || "";
  const user: AuthUser = {
    id: userSub,
    sub: userSub,
    email: payload?.email || email,
    name: payload?.name || email.split("@")[0],
    role: "RECRUITER",
  };

  localStorage.setItem(RECRUITER_ID_KEY, authResult.IdToken);
  localStorage.setItem(RECRUITER_ACCESS_KEY, authResult.AccessToken);
  if (authResult.RefreshToken) localStorage.setItem(RECRUITER_REFRESH_KEY, authResult.RefreshToken);
  localStorage.setItem(RECRUITER_USER_KEY, JSON.stringify(user));

  return user;
}

export function getRecruiterToken(): string | null {
  return localStorage.getItem(RECRUITER_ID_KEY);
}

export function getRecruiterUser(): AuthUser | null {
  const stored = localStorage.getItem(RECRUITER_USER_KEY);
  return stored ? JSON.parse(stored) : null;
}

export function signOutRecruiter(): void {
  localStorage.removeItem(RECRUITER_ID_KEY);
  localStorage.removeItem(RECRUITER_ACCESS_KEY);
  localStorage.removeItem(RECRUITER_REFRESH_KEY);
  localStorage.removeItem(RECRUITER_USER_KEY);
  localStorage.removeItem("recruitai_tenant_id");
}

// ----------------- Candidate Auth -----------------

export async function signUpCandidate(email: string, pass: string, fullName: string): Promise<any> {
  return await cognitoRequest("SignUp", {
    ClientId: CONFIG.COGNITO_CLIENT_ID,
    Username: email.trim(),
    Password: pass,
    UserAttributes: [
      { Name: "email", Value: email.trim() },
      { Name: "name", Value: fullName.trim() },
    ],
  });
}

export async function confirmCandidateSignUp(email: string, code: string): Promise<any> {
  return await cognitoRequest("ConfirmSignUp", {
    ClientId: CONFIG.COGNITO_CLIENT_ID,
    Username: email.trim(),
    ConfirmationCode: code.trim(),
  });
}

export async function resendConfirmationCode(email: string): Promise<any> {
  return await cognitoRequest("ResendConfirmationCode", {
    ClientId: CONFIG.COGNITO_CLIENT_ID,
    Username: email.trim(),
  });
}

export async function forgotPassword(email: string): Promise<any> {
  return await cognitoRequest("ForgotPassword", {
    ClientId: CONFIG.COGNITO_CLIENT_ID,
    Username: email.trim(),
  });
}

export async function confirmForgotPassword(email: string, code: string, newPass: string): Promise<any> {
  return await cognitoRequest("ConfirmForgotPassword", {
    ClientId: CONFIG.COGNITO_CLIENT_ID,
    Username: email.trim(),
    ConfirmationCode: code.trim(),
    Password: newPass,
  });
}

export async function signInCandidate(email: string, pass: string): Promise<AuthUser> {
  const result = await cognitoRequest("InitiateAuth", {
    AuthFlow: "USER_PASSWORD_AUTH",
    ClientId: CONFIG.COGNITO_CLIENT_ID,
    AuthParameters: {
      USERNAME: email.trim(),
      PASSWORD: pass,
    },
  });

  const authResult = result.AuthenticationResult;
  if (!authResult?.IdToken) throw new Error("Invalid response from authentication server");

  const payload = parseJwt(authResult.IdToken);
  const userSub = payload?.sub || "";
  const user: AuthUser = {
    id: userSub,
    sub: userSub,
    email: payload?.email || email,
    name: payload?.name || email.split("@")[0],
    role: "CANDIDATE",
  };

  localStorage.setItem(CANDIDATE_ID_KEY, authResult.IdToken);
  localStorage.setItem(CANDIDATE_ACCESS_KEY, authResult.AccessToken);
  if (authResult.RefreshToken) localStorage.setItem(CANDIDATE_REFRESH_KEY, authResult.RefreshToken);
  localStorage.setItem(CANDIDATE_USER_KEY, JSON.stringify(user));

  return user;
}

export function getCandidateToken(): string | null {
  return localStorage.getItem(CANDIDATE_ID_KEY);
}

function tokenKeys(portal: AuthPortal) {
  return portal === "recruiter"
    ? { id: RECRUITER_ID_KEY, access: RECRUITER_ACCESS_KEY, refresh: RECRUITER_REFRESH_KEY }
    : { id: CANDIDATE_ID_KEY, access: CANDIDATE_ACCESS_KEY, refresh: CANDIDATE_REFRESH_KEY };
}

export async function getValidToken(portal: AuthPortal): Promise<string | null> {
  const keys = tokenKeys(portal);
  const current = localStorage.getItem(keys.id);
  if (isTokenValid(current)) return current;
  const refreshToken = localStorage.getItem(keys.refresh);
  if (!refreshToken) return null;
  try {
    const result = await cognitoRequest("InitiateAuth", {
      AuthFlow: "REFRESH_TOKEN_AUTH",
      ClientId: CONFIG.COGNITO_CLIENT_ID,
      AuthParameters: { REFRESH_TOKEN: refreshToken },
    });
    const auth = result.AuthenticationResult;
    if (!auth?.IdToken) throw new Error("Refresh response did not contain an ID token");
    localStorage.setItem(keys.id, auth.IdToken);
    if (auth.AccessToken) localStorage.setItem(keys.access, auth.AccessToken);
    return auth.IdToken;
  } catch {
    if (portal === "recruiter") signOutRecruiter(); else signOutCandidate();
    return null;
  }
}

export function getCandidateUser(): AuthUser | null {
  const stored = localStorage.getItem(CANDIDATE_USER_KEY);
  return stored ? JSON.parse(stored) : null;
}

export function signOutCandidate(): void {
  localStorage.removeItem(CANDIDATE_ID_KEY);
  localStorage.removeItem(CANDIDATE_ACCESS_KEY);
  localStorage.removeItem(CANDIDATE_REFRESH_KEY);
  localStorage.removeItem(CANDIDATE_USER_KEY);
}

export function isTokenValid(token?: string | null): boolean {
  if (!token) return false;
  const payload = parseJwt(token);
  if (!payload?.exp) return false;
  return payload.exp * 1000 > Date.now();
}
