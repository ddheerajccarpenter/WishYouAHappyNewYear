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

function splitUnbrokenToken(
  ctx: CanvasRenderingContext2D,
  token: string,
  maxWidth: number,
): string[] {
  if (ctx.measureText(token).width <= maxWidth) return [token];
  const parts: string[] = [];
  let current = "";
  for (const ch of Array.from(token)) {
    const candidate = current + ch;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      parts.push(current);
      current = ch;
    } else {
      current = candidate;
    }
  }
  if (current) parts.push(current);
  return parts;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = Infinity,
): number {
  const tokens = text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((word) => splitUnbrokenToken(ctx, word, maxWidth));
  const lines: string[] = [];
  let line = "";

  for (const token of tokens) {
    const testLine = line ? `${line} ${token}` : token;
    if (ctx.measureText(testLine).width > maxWidth && line) {
      lines.push(line);
      line = token;
    } else {
      line = testLine;
    }
  }
  if (line) lines.push(line);

  if (Number.isFinite(maxLines) && lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1] ?? "";
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[maxLines - 1] = `${last}…`;
  }

  let y = startY;
  for (const l of lines) {
    ctx.fillText(l, x, y, maxWidth);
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
  ctx.fillText("New Year 2027 · Time Capsule Invitation", 600, 108, 1040);

  ctx.fillStyle = "#15171D";
  ctx.font = "600 48px Georgia, serif";
  const recipientTitle = `For ${params.recipientName}`;
  const titleNextY = wrapText(ctx, recipientTitle, 600, 182, 1000, 56, 2);

  ctx.fillStyle = "#595D68";
  ctx.font = "400 22px Georgia, serif";
  const greetingNextY = wrapText(
    ctx,
    `“${params.greetingMessage}”`,
    600,
    Math.max(titleNextY + 14, 260),
    880,
    34,
    5,
  );

  const promptY = Math.min(Math.max(greetingNextY + 26, 444), 492);
  ctx.fillStyle = "#15171D";
  ctx.font = "600 20px system-ui, sans-serif";
  ctx.fillText(
    "Leave a 2026 memory photograph, a sealed note, or a wish for 2027.",
    600,
    promptY,
    1020,
  );

  ctx.fillStyle = "#8F6D2E";
  ctx.font = "600 18px ui-monospace, Menlo, monospace";
  ctx.fillText(`Opens ${RELEASE_DISPLAY_LABEL}`, 600, Math.max(promptY + 42, 540), 1020);

  ctx.fillStyle = "#15171D";
  ctx.font = "500 17px ui-monospace, Menlo, monospace";
  const urlNextY = wrapText(
    ctx,
    params.invitationUrl,
    600,
    Math.max(promptY + 84, 588),
    1000,
    24,
    2,
  );

  ctx.fillStyle = "#595D68";
  ctx.font = "400 17px system-ui, sans-serif";
  ctx.fillText(
    `Curated by ${params.creatorName} · Account-free contribution`,
    600,
    Math.min(Math.max(urlNextY + 14, 654), 686),
    1020,
  );

  triggerDownload(
    canvas,
    `time-capsule-invitation-${params.recipientName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "capsule"}.png`,
  );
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
  ctx.fillText("Private Owner Recovery Key · Keep Offline", 600, 108, 1040);

  ctx.fillStyle = "#F5F0E7";
  ctx.font = "600 42px Georgia, serif";
  const titleNextY = wrapText(ctx, `Time Capsule · ${params.recipientName}`, 600, 174, 1000, 48, 2);

  const boxTop = Math.max(titleNextY + 18, 248);
  ctx.fillStyle = "#171B23";
  ctx.fillRect(210, boxTop, 780, 128);
  ctx.strokeStyle = "#C8A25A";
  ctx.lineWidth = 2;
  ctx.strokeRect(210, boxTop, 780, 128);

  ctx.fillStyle = "#E0C284";
  ctx.font = "700 42px ui-monospace, Menlo, monospace";
  ctx.fillText(params.recoveryCode, 600, boxTop + 78, 740);

  ctx.fillStyle = "#B8BDC7";
  ctx.font = "400 18px system-ui, sans-serif";
  const descNextY = wrapText(
    ctx,
    "Use this key on /manage to edit capsule styling, rotate or revoke invitations, and open unlocked memories.",
    600,
    boxTop + 178,
    980,
    26,
    2,
  );

  ctx.fillStyle = "#8B92A0";
  ctx.font = "500 16px ui-monospace, Menlo, monospace";
  const uuidNextY = wrapText(ctx, `Capsule UUID: ${params.capsuleId}`, 600, descNextY + 16, 1020, 22, 1);
  const inviteNextY = wrapText(
    ctx,
    `Public Invite: ${params.invitationUrl}`,
    600,
    uuidNextY + 10,
    1020,
    22,
    2,
  );
  ctx.fillText(`Scheduled Reveal: ${RELEASE_DISPLAY_LABEL}`, 600, Math.min(inviteNextY + 14, 686), 1040);

  triggerDownload(canvas, `capsule-recovery-key-${params.capsuleId.slice(0, 8)}.png`);
}
