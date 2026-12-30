import { useMemo } from "react";
import { encode, renderSVG } from "uqr";
import { Download } from "lucide-react";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { SECONDARY_SMOKED_GLASS } from "../lib/glassProps";

export function InviteQrCard({
  invitationUrl,
  recipientName,
}: {
  invitationUrl: string;
  recipientName: string;
}) {
  const qrModel = useMemo(() => {
    const encoded = encode(invitationUrl, { ecc: "M", border: 2 });
    const rects: string[] = [];
    const size = encoded.size;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (encoded.data[y]?.[x]) {
          rects.push(`M${x},${y}h1v1h-1z`);
        }
      }
    }
    return {
      size,
      pathData: rects.join(""),
    };
  }, [invitationUrl]);

  const handleDownloadQrPng = () => {
    const svgMarkup = renderSVG(invitationUrl, {
      ecc: "M",
      border: 2,
      blackColor: "#0A0B0E",
      whiteColor: "#F1EFEA",
    });
    const svgBlob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#F1EFEA";
        ctx.fillRect(0, 0, 512, 512);
        ctx.drawImage(img, 24, 24, 464, 464);
        const link = document.createElement("a");
        link.download = `capsule-qr-${recipientName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
        link.href = canvas.toDataURL("image/png");
        link.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="qr-invite-widget">
      <div className="qr-svg-frame">
        <svg
          viewBox={`0 0 ${qrModel.size} ${qrModel.size}`}
          role="img"
          aria-label={`QR code for ${recipientName}'s invitation link`}
          shapeRendering="crispEdges"
        >
          <rect width={qrModel.size} height={qrModel.size} fill="#F1EFEA" />
          <path d={qrModel.pathData} fill="#0A0B0E" />
        </svg>
      </div>
      <div className="qr-invite-meta">
        <strong>Scannable invitation QR</strong>
        <span>Shares public invite only — zero owner credentials included.</span>
        <GlassButton
          size="sm"
          {...SECONDARY_SMOKED_GLASS}
          className="qr-download-btn"
          icon={<Download size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
          iconPosition="start"
          onClick={handleDownloadQrPng}
        >
          Download QR (PNG)
        </GlassButton>
      </div>
    </div>
  );
}
