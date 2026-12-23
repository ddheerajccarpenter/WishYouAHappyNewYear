import { useMemo } from "react";
import { renderSVG } from "uqr";
import { Download } from "lucide-react";

export function InviteQrCard({
  invitationUrl,
  recipientName,
}: {
  invitationUrl: string;
  recipientName: string;
}) {
  const svgMarkup = useMemo(() => {
    return renderSVG(invitationUrl, {
      ecc: "M",
      border: 2,
      blackColor: "#15171D",
      whiteColor: "#F4EFE6",
    });
  }, [invitationUrl]);

  const handleDownloadQrPng = () => {
    const svgBlob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#F4EFE6";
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
      <div
        className="qr-svg-frame"
        aria-label={`QR code for ${recipientName}'s invitation link`}
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
      />
      <div className="qr-invite-meta">
        <strong>Scannable Invitation QR</strong>
        <span>Shares public invitation link only — zero owner credentials included.</span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadQrPng}>
          <Download size={14} />
          <span>Download QR (PNG)</span>
        </button>
      </div>
    </div>
  );
}
