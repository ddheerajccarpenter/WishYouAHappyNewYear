import type { Context } from "hono";
import { signSessionToken, verifySessionToken } from "./crypto";

export const OWNER_COOKIE_NAME = "ny27_owner";
export const ADMIN_COOKIE_NAME = "ny27_admin";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type AppEnv = {
  Bindings: Cloudflare.Env;
};

export interface OwnerSessionPayload {
  kind: "owner";
  capsuleId: string;
  exp: number;
  [key: string]: string | number;
}

export interface AdminSessionPayload {
  kind: "admin";
  sessionId: string;
  exp: number;
  [key: string]: string | number;
}

export function getTokenPepper(env: Cloudflare.Env): string {
  if (env.TOKEN_PEPPER && env.TOKEN_PEPPER.length > 0) {
    return env.TOKEN_PEPPER;
  }
  if (env.APP_ENV === "development") {
    return "dev-local-pepper-fallback";
  }
  throw new Error("Missing TOKEN_PEPPER secret binding");
}

export function getAdminEmail(env: Cloudflare.Env): string {
  if (env.ADMIN_EMAIL && env.ADMIN_EMAIL.length > 0) {
    return env.ADMIN_EMAIL.trim().toLowerCase();
  }
  throw new Error("Missing ADMIN_EMAIL secret binding");
}

export function getAdminPasscode(env: Cloudflare.Env): string {
  if (env.ADMIN_PASSCODE && env.ADMIN_PASSCODE.length > 0) {
    return env.ADMIN_PASSCODE;
  }
  throw new Error("Missing ADMIN_PASSCODE secret binding");
}

export function parseCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eqIndex = part.indexOf("=");
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eqIndex + 1).trim());
    }
  }
  return null;
}

function buildCookieHeader(
  request: Request,
  name: string,
  value: string,
  maxAgeSeconds: number,
): string {
  const url = new URL(request.url);
  const isSecure = url.protocol === "https:";
  const attrs = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isSecure) {
    attrs.push("Secure");
  }
  return attrs.join("; ");
}

export async function issueOwnerCookie(c: Context<AppEnv>, capsuleId: string): Promise<string> {
  const token = await signSessionToken(
    {
      kind: "owner",
      capsuleId,
      exp: Date.now() + SESSION_TTL_MS,
    },
    getTokenPepper(c.env),
  );
  return buildCookieHeader(c.req.raw, OWNER_COOKIE_NAME, token, Math.floor(SESSION_TTL_MS / 1000));
}

export async function issueAdminCookie(
  c: Context<AppEnv>,
  sessionId: string = crypto.randomUUID(),
): Promise<{ cookie: string; sessionId: string; expiresAtIso: string }> {
  const exp = Date.now() + 12 * 60 * 60 * 1000;
  const token = await signSessionToken(
    {
      kind: "admin",
      sessionId,
      exp,
    },
    getTokenPepper(c.env),
  );
  return {
    cookie: buildCookieHeader(c.req.raw, ADMIN_COOKIE_NAME, token, 12 * 60 * 60),
    sessionId,
    expiresAtIso: new Date(exp).toISOString(),
  };
}

export function clearCookieHeader(request: Request, name: string): string {
  return buildCookieHeader(request, name, "", 0);
}

export async function readOwnerSession(c: Context<AppEnv>): Promise<OwnerSessionPayload | null> {
  const token = parseCookie(c.req.header("Cookie"), OWNER_COOKIE_NAME);
  if (!token) return null;
  const payload = await verifySessionToken<OwnerSessionPayload>(token, getTokenPepper(c.env));
  if (!payload || payload.kind !== "owner" || typeof payload.capsuleId !== "string") {
    return null;
  }
  return payload;
}

export async function readAdminSession(c: Context<AppEnv>): Promise<AdminSessionPayload | null> {
  const token = parseCookie(c.req.header("Cookie"), ADMIN_COOKIE_NAME);
  if (!token) return null;
  const payload = await verifySessionToken<AdminSessionPayload>(token, getTokenPepper(c.env));
  if (!payload || payload.kind !== "admin" || typeof payload.sessionId !== "string") {
    return null;
  }
  return payload;
}
