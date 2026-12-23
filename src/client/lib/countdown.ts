import { RELEASE_AT_MS } from "../../shared/constants";

export interface CountdownSnapshot {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalRemainingMs: number;
  isReached: boolean;
}

export function computeCountdown(
  targetIsoOrMs: string | number = RELEASE_AT_MS,
  serverClockOffsetMs = 0,
): CountdownSnapshot {
  const targetMs =
    typeof targetIsoOrMs === "number" ? targetIsoOrMs : Date.parse(targetIsoOrMs) || RELEASE_AT_MS;
  const authoritativeNow = Date.now() + serverClockOffsetMs;
  const diff = Math.max(0, targetMs - authoritativeNow);

  if (diff <= 0) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalRemainingMs: 0,
      isReached: true,
    };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    days,
    hours,
    minutes,
    seconds,
    totalRemainingMs: diff,
    isReached: false,
  };
}
