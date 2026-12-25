import type { ContributionCounts } from "../../shared/contracts";

/**
 * Lightweight Supabase Realtime Broadcast channel for anonymous public capsule updates.
 * Uses only the public project URL and anon key for ephemeral UI count sync; never
 * reads private tables or carries secret credentials.
 */
export function subscribeCapsuleBroadcast(
  shareToken: string,
  onCounts: (counts: ContributionCounts) => void,
): { broadcastCounts: (counts: ContributionCounts) => void; disconnect: () => void } {
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

  if (!supabaseUrl || !anonKey || typeof WebSocket === "undefined") {
    return { broadcastCounts: () => {}, disconnect: () => {} };
  }

  let closed = false;
  let refCounter = 1;
  let hbTimer: number | null = null;
  let ws: WebSocket | null = null;
  const topic = `realtime:capsule-${shareToken}`;

  const sendFrame = (event: string, payload: Record<string, unknown>) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify({
        topic,
        event,
        payload,
        ref: String(refCounter++),
      }),
    );
  };

  try {
    const wsBase = supabaseUrl.replace(/^http/, "ws").replace(/\/+$/, "");
    ws = new WebSocket(
      `${wsBase}/realtime/v1/websocket?apikey=${encodeURIComponent(anonKey)}&vsn=1.0.0`,
    );

    ws.addEventListener("open", () => {
      if (closed) return;
      sendFrame("phx_join", {
        config: {
          broadcast: { ack: false, self: false },
        },
      });
      hbTimer = window.setInterval(() => {
        if (!ws || ws.readyState !== WebSocket.OPEN) return;
        ws.send(
          JSON.stringify({
            topic: "phoenix",
            event: "heartbeat",
            payload: {},
            ref: String(refCounter++),
          }),
        );
      }, 25_000);
    });

    ws.addEventListener("message", (evt) => {
      try {
        const msg = JSON.parse(String(evt.data)) as {
          event?: string;
          payload?: { event?: string; payload?: { counts?: ContributionCounts } };
        };
        if (
          msg.event === "broadcast" &&
          msg.payload?.event === "counts_updated" &&
          msg.payload.payload?.counts
        ) {
          onCounts(msg.payload.payload.counts);
        }
      } catch {
        // Ignore malformed realtime frames cleanly
      }
    });
  } catch {
    // Graceful fallback to background polling when WebSocket cannot connect
  }

  return {
    broadcastCounts: (counts: ContributionCounts) => {
      sendFrame("broadcast", {
        type: "broadcast",
        event: "counts_updated",
        payload: { counts },
      });
    },
    disconnect: () => {
      closed = true;
      if (hbTimer !== null) {
        window.clearInterval(hbTimer);
        hbTimer = null;
      }
      ws?.close();
      ws = null;
    },
  };
}
