export function safeInternalDestination(value: unknown, fallback: string) {
  const candidate = typeof value === "object" && value !== null && "pathname" in value ? value as { pathname?: unknown; search?: unknown; hash?: unknown } : undefined;
  const pathname = typeof candidate?.pathname === "string" ? candidate.pathname : "";
  if (!pathname.startsWith("/") || pathname.startsWith("//")) return fallback;
  const search = typeof candidate?.search === "string" && candidate.search.startsWith("?") ? candidate.search : "";
  const hash = typeof candidate?.hash === "string" && candidate.hash.startsWith("#") ? candidate.hash : "";
  return `${pathname}${search}${hash}`;
}

export function authenticationErrorMessage(error: unknown, fallback: string) {
  const value = error instanceof Error ? error.message : "";
  if (/UserNotConfirmed|not confirmed/i.test(value)) return "Verify your email address before signing in.";
  if (/CodeMismatch|invalid.*code/i.test(value)) return "That verification code is not valid. Check the code and try again.";
  if (/ExpiredCode|expired.*code/i.test(value)) return "That verification code has expired. Request a new code and try again.";
  if (/UsernameExists|already exists/i.test(value)) return "An account with this email address already exists. Try signing in instead.";
  if (/NotAuthorized|incorrect username or password/i.test(value)) return "The email address or password is not correct.";
  return fallback;
}
