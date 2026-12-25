export interface RecentCapsuleEntry {
  id: string;
  recipientName: string;
  shareToken: string;
  ownerSecretHint: string;
  createdAt: string;
}

const STORAGE_KEY = "ny27_recent_capsules";

export function readRecentCapsules(): RecentCapsuleEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentCapsuleEntry =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as RecentCapsuleEntry).shareToken === "string" &&
        typeof (item as RecentCapsuleEntry).recipientName === "string",
    );
  } catch {
    return [];
  }
}

export function rememberCreatedCapsule(entry: RecentCapsuleEntry): void {
  try {
    const existing = readRecentCapsules().filter((item) => item.id !== entry.id);
    const next = [entry, ...existing].slice(0, 6);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors in private browsing
  }
}
