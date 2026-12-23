import { RELEASE_DISPLAY_LABEL } from "../../shared/constants";

function drawArchivalFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  theme: "ivory" | "charcoal",
) {
  ctx.fillStyle = theme === "ivory" ? "#F4EFE6" : "#0F1218";
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "#C8A25A";
  ctx.lineWidth = 3;
  ctx.strokeRect(32, 32, width - 64, height - 64);

  ctx.strokeStyle =
    theme === "ivory" ? "rgba(21, 23, 29, 0.16)" : "rgba(200, 162, 90, 0.28)";
  ctx.lineWidth = 1;
  ctx.strokeRect(46, 46, width - 92, height - 92);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
): number {
  const words = text.split(/\s+/);
  let line = "";
  let y = startY;

  for (const word of words) {
    const testLine = line ? `${line} ${word}` : word;
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      line = word;
      y += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
}

function triggerDownload(canvas: HTMLCanvasElement, filename: string) {
  const link = document.createElement("a");
  link.download = filename;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

export function downloadInvitationCard(params: {
  recipientName: string;
  creatorName: string;
  greetingMessage: string;
  invitationUrl: string;
}) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 760;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  drawArchivalFrame(ctx, canvas.width, canvas.height, "ivory");

  ctx.textAlign = "center";
  ctx.fillStyle = "#8F6D2E";
  ctx.font = "600 18px ui-monospace, Menlo, monospace";
  ctx.fillText("NEW YEAR 2027 · TIME CAPSULE INVITATION", 600, 118);

  ctx.fillStyle = "#15171D";
  ctx.font = "600 62px Georgia, serif";
  ctx.fillText(`For ${params.recipientName}`, 600, 206);

  ctx.fillStyle = "#595D68";
  ctx.font = "400 24px Georgia, serif";
  const nextY = wrapText(ctx, `"${params.greetingMessage}"`, 600, 286, 860, 38);

  ctx.fillStyle = "#15171D";
  ctx.font = "600 20px system-ui, sans-serif";
  ctx.fillText(
    "Leave a 2026 memory photograph, a sealed mystery note, or a wish for 2027.",
    600,
    Math.max(nextY + 34, 420),
  );

  ctx.fillStyle = "#8F6D2E";
  ctx.font = "600 19px ui-monospace, Menlo, monospace";
  ctx.fillText(`OPENS ${RELEASE_DISPLAY_LABEL.toUpperCase()}`, 600, 520);

  ctx.fillStyle = "#15171D";
  ctx.font = "500 18px ui-monospace, Menlo, monospace";
  ctx.fillText(params.invitationUrl, 600, 598);

  ctx.fillStyle = "#595D68";
  ctx.font = "400 17px system-ui, sans-serif";
  ctx.fillText(`Curated by ${params.creatorName} · Account-free contribution`, 600, 654);

  triggerDownload(canvas, `time-capsule-invitation-${params.recipientName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`);
}

export function downloadRecoveryCard(params: {
  capsuleId: string;
  recipientName: string;
  recoveryCode: string;
  invitationUrl: string;
}) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 760;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  drawArchivalFrame(ctx, canvas.width, canvas.height, "charcoal");

  ctx.textAlign = "center";
  ctx.fillStyle = "#DFBF7D";
  ctx.font = "600 18px ui-monospace, Menlo, monospace";
  ctx.fillText("PRIVATE OWNER RECOVERY CREDENTIAL · KEEP OFFLINE", 600, 120);

  ctx.fillStyle = "#F5F0E7";
  ctx.font = "600 50px Georgia, serif";
  ctx.fillText(`Time Capsule · ${params.recipientName}`, 600, 198);

  ctx.fillStyle = "#171B23";
  ctx.fillRect(210, 260, 780, 140);
  ctx.strokeStyle = "#C8A25A";
  ctx.lineWidth = 2;
  ctx.strokeRect(210, 260, 780, 140);

  ctx.fillStyle = "#E0C284";
  ctx.font = "700 44px ui-monospace, Menlo, monospace";
  ctx.fillText(params.recoveryCode, 600, 344);

  ctx.fillStyle = "#B8BDC7";
  ctx.font = "400 19px system-ui, sans-serif";
  ctx.fillText(
    "Use this key on /manage to edit capsule styling, rotate/revoke invitations, and open unlocked memories.",
    600,
    468,
  );

  ctx.fillStyle = "#8B92A0";
  ctx.font = "500 17px ui-monospace, Menlo, monospace";
  ctx.fillText(`Capsule UUID: ${params.capsuleId}`, 600, 540);
  ctx.fillText(`Public Invite: ${params.invitationUrl}`, 600, 578);
  ctx.fillText(`Scheduled Reveal: ${RELEASE_DISPLAY_LABEL}`, 600, 616);

  triggerDownload(canvas, `capsule-recovery-key-${params.capsuleId.slice(0, 8)}.png`);
}
