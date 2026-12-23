import type {
  AdminOverviewResponse,
  CreateCapsuleRequest,
  CreateCapsuleResponse,
  MysteryBoxInput,
  OwnerCapsuleResponse,
  PublicCapsuleSummary,
  UnlockedCollectionResponse,
  UpdateOwnerCapsuleRequest,
  WishInput,
} from "../../shared/contracts";

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = "API_ERROR") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function getAdminTabId(): string {
  if (typeof window === "undefined") return "server-tab";
  const key = "ny27_admin_tab_id";
  let existing = window.sessionStorage.getItem(key);
  if (!existing) {
    existing = crypto.randomUUID();
    window.sessionStorage.setItem(key, existing);
  }
  return existing;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const isAdminUrl = url.startsWith("/api/admin/");
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: "include",
      ...init,
      headers: {
        ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        ...(isAdminUrl ? { "X-Admin-Tab-Id": getAdminTabId() } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError("Network connection failed. Check your connection and try again.", 0, "NETWORK_ERROR");
  }

  let data: Record<string, unknown> | null = null;
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message =
      (data && typeof data.error === "string" && data.error) ||
      `Request failed (${response.status})`;
    const code = (data && typeof data.code === "string" && data.code) || "API_ERROR";
    throw new ApiError(message, response.status, code);
  }

  return data as unknown as T;
}

export function fetchGreeting() {
  return requestJson<{
    greeting: { headline: string; supportingLine: string; sharedNote: string };
    releaseAt: string;
    releaseAtMs: number;
    serverTimeMs: number;
    isGlobalNewYearReached: boolean;
  }>("/api/public/greeting");
}

export function createCapsule(payload: CreateCapsuleRequest) {
  return requestJson<CreateCapsuleResponse>("/api/capsules", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchInvitation(shareToken: string) {
  return requestJson<{
    capsule: PublicCapsuleSummary;
    greeting: { headline: string; supportingLine: string; sharedNote: string };
  }>(`/api/invitations/${encodeURIComponent(shareToken)}`);
}

export function fetchInvitationCollection(shareToken: string) {
  return requestJson<UnlockedCollectionResponse>(
    `/api/invitations/${encodeURIComponent(shareToken)}/collection`,
  );
}

export function submitMemoryEntry(
  shareToken: string,
  formData: FormData,
  onProgress: (percent: number) => void,
): Promise<{ entryId: string; photoCount: number; counts: PublicCapsuleSummary["counts"] }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/invitations/${encodeURIComponent(shareToken)}/memories`);
    xhr.withCredentials = true;

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };

    xhr.onload = () => {
      let body: Record<string, unknown> | null = null;
      try {
        body = JSON.parse(xhr.responseText) as Record<string, unknown>;
      } catch {
        body = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && body) {
        resolve(
          body as unknown as {
            entryId: string;
            photoCount: number;
            counts: PublicCapsuleSummary["counts"];
          },
        );
      } else {
        reject(
          new ApiError(
            (body && typeof body.error === "string" && body.error) || "Upload failed.",
            xhr.status,
            (body && typeof body.code === "string" && body.code) || "UPLOAD_FAILED",
          ),
        );
      }
    };

    xhr.onerror = () => {
      reject(new ApiError("Network interruption during upload.", 0, "NETWORK_ERROR"));
    };

    xhr.send(formData);
  });
}

export function submitMysteryBox(shareToken: string, payload: MysteryBoxInput) {
  return requestJson<{ id: string; counts: PublicCapsuleSummary["counts"] }>(
    `/api/invitations/${encodeURIComponent(shareToken)}/mystery-boxes`,
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export function submitWish(shareToken: string, payload: WishInput) {
  return requestJson<{ id: string; counts: PublicCapsuleSummary["counts"] }>(
    `/api/invitations/${encodeURIComponent(shareToken)}/wishes`,
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export function recoverOwnerCapsule(recoveryCode: string, capsuleId?: string) {
  return requestJson<OwnerCapsuleResponse>("/api/owner/recover", {
    method: "POST",
    body: JSON.stringify({ recoveryCode, ...(capsuleId ? { capsuleId } : {}) }),
  });
}

export function fetchOwnerCapsule() {
  return requestJson<OwnerCapsuleResponse>("/api/owner/capsule");
}

export function updateOwnerCapsule(payload: UpdateOwnerCapsuleRequest) {
  return requestJson<OwnerCapsuleResponse>("/api/owner/capsule", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function rotateOwnerShareLink() {
  return requestJson<{ shareToken: string; shareStatus: "active" }>(
    "/api/owner/capsule/rotate-link",
    { method: "POST" },
  );
}

export function revokeOwnerShareLink() {
  return requestJson<{ shareToken: string; shareStatus: "revoked" }>(
    "/api/owner/capsule/revoke-link",
    { method: "POST" },
  );
}

export function restoreOwnerShareLink() {
  return requestJson<{ shareToken: string; shareStatus: "active" }>(
    "/api/owner/capsule/restore-link",
    { method: "POST" },
  );
}

export function ownerLogout() {
  return requestJson<{ ok: boolean }>("/api/owner/logout", { method: "POST" });
}

export function markMysteryBoxOpened(boxId: string) {
  return requestJson<{ ok: boolean; openedAt: string }>(
    `/api/owner/mystery-boxes/${encodeURIComponent(boxId)}/open`,
    { method: "POST" },
  );
}

export function deleteOwnerContribution(type: "memory" | "mystery" | "wish", id: string) {
  return requestJson<{ ok: boolean }>(
    `/api/owner/contributions/${type}/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

// Admin API
export function adminLogin(email: string, passcode: string) {
  return requestJson<{ authenticated: boolean; activePages: number; maxPages: number }>(
    "/api/admin/login",
    {
      method: "POST",
      body: JSON.stringify({ email, passcode, tabId: getAdminTabId() }),
    },
  );
}

export function adminReleaseSessions(email: string, passcode: string) {
  return requestJson<{ authenticated: boolean; activePages: number; maxPages: number }>(
    "/api/admin/release-sessions",
    {
      method: "POST",
      body: JSON.stringify({ email, passcode, tabId: getAdminTabId() }),
    },
  );
}

export function adminHeartbeat() {
  return requestJson<{ ok: boolean; activePages: number; maxPages: number }>(
    "/api/admin/heartbeat",
    { method: "POST" },
  );
}

export function adminLogout() {
  return requestJson<{ ok: boolean }>("/api/admin/logout", { method: "POST" });
}

export function fetchAdminSession() {
  return requestJson<{ authenticated: boolean; activePages?: number; maxPages?: number }>(
    "/api/admin/session",
  );
}

export function fetchAdminOverview() {
  return requestJson<AdminOverviewResponse>("/api/admin/overview");
}

export function fetchAdminCapsules(params: {
  page: number;
  pageSize: number;
  search: string;
  status: string;
  lock: string;
}) {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
    status: params.status,
    lock: params.lock,
  });
  return requestJson<{
    page: number;
    pageSize: number;
    total: number;
    items: Array<{
      id: string;
      capsuleType: "self" | "gift";
      creatorName: string;
      recipientName: string;
      shareStatus: "active" | "revoked";
      isModeratedHidden: boolean;
      unlockAt: string;
      isUnlocked: boolean;
      counts: PublicCapsuleSummary["counts"];
      createdAt: string;
      updatedAt: string;
    }>;
  }>(`/api/admin/capsules?${qs.toString()}`);
}

export function fetchAdminCapsuleDetail(id: string) {
  return requestJson<{
    id: string;
    capsuleType: "self" | "gift";
    creatorName: string;
    recipientName: string;
    greetingMessage: string;
    shareToken: string;
    shareStatus: "active" | "revoked";
    ownerSecretHint: string;
    isModeratedHidden: boolean;
    unlockAt: string;
    isUnlocked: boolean;
    counts: PublicCapsuleSummary["counts"];
    createdAt: string;
    updatedAt: string;
  }>(`/api/admin/capsules/${encodeURIComponent(id)}`);
}

export function patchAdminCapsule(
  id: string,
  body: { shareStatus?: "active" | "revoked"; isModeratedHidden?: boolean; unlockAt?: string },
) {
  return requestJson<{ ok: boolean }>(`/api/admin/capsules/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function fetchAdminContributors(params: { page: number; pageSize: number; search: string }) {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
  });
  return requestJson<{
    page: number;
    pageSize: number;
    total: number;
    items: Array<{
      id: string;
      capsuleId: string;
      recipientName: string;
      displayName: string;
      isAnonymous: boolean;
      ipHash: string | null;
      createdAt: string;
    }>;
  }>(`/api/admin/contributors?${qs.toString()}`);
}

export function fetchAdminContributions(params: {
  page: number;
  pageSize: number;
  search: string;
  kind: "all" | "memory" | "mystery" | "wish";
  status: string;
}) {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
    kind: params.kind,
    status: params.status,
  });
  return requestJson<{
    page: number;
    pageSize: number;
    total: number;
    items: Array<Record<string, unknown>>;
  }>(`/api/admin/contributions?${qs.toString()}`);
}

export function patchAdminModeration(
  type: "memory" | "mystery" | "wish",
  id: string,
  status: "visible" | "flagged" | "removed",
) {
  return requestJson<{ ok: boolean }>(
    `/api/admin/contributions/${type}/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    },
  );
}

export function fetchAdminSecurityLogs(params: {
  page: number;
  pageSize: number;
  search: string;
  eventType: string;
}) {
  const qs = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
    eventType: params.eventType,
  });
  return requestJson<{
    page: number;
    pageSize: number;
    total: number;
    items: Array<{
      id: string;
      event_type: string;
      actor_type: string;
      capsule_id: string | null;
      ip_hash: string | null;
      detail_json: string;
      created_at: string;
    }>;
  }>(`/api/admin/security-logs?${qs.toString()}`);
}

export function fetchAdminHealth() {
  return requestJson<{
    dbOk: boolean;
    dbLatencyMs: number;
    r2Ok: boolean;
    appEnv: string;
    releaseAt: string;
    serverTimeMs: number;
  }>("/api/admin/health");
}
