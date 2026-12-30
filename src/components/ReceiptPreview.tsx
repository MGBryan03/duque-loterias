import { useEffect, useState } from "react";
import QRCode from "qrcode";
import type { ReceiptLayout } from "@/lib/printers/printer_service";
import { cn } from "@/lib/utils";

/**
 * Renderiza na tela o cupom que o driver selecionado produziria.
 * A aparência muda conforme o SDK ativo no terminal.
 */
export function ReceiptPreview({
  layout,
  qrPayload,
}: {
  layout: ReceiptLayout;
  qrPayload?: string;
}) {
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    if (!layout.showQr || !qrPayload) {
      setQr(null);
      return;
    }
    QRCode.toDataURL(qrPayload, { margin: 1, width: layout.qrSize * 2 })
      .then(setQr)
      .catch(() => setQr(null));
  }, [layout.showQr, layout.qrSize, qrPayload]);

  const wide = layout.widthChars >= 40;
  const divider = layout.dividerChar.repeat(layout.widthChars);

  return (
    <div className="flex flex-col items-center gap-2">
      <p className="rounded bg-amber-500/15 px-2 py-1 text-center text-[11px] font-bold uppercase tracking-wider text-amber-600">
        Amostra DEMO — não é bilhete válido
      </p>
      <div
        className={cn(
          "receipt-paper w-full px-4 py-4 text-[11px] leading-relaxed shadow-lg",
          wide ? "max-w-[22rem]" : "max-w-[17rem]",
          layout.density === "bold" && "font-semibold",
        )}
        style={{
          clipPath: layout.paperCut
            ? "polygon(0 0, 100% 0, 100% 100%, 96% 98.5%, 92% 100%, 88% 98.5%, 84% 100%, 80% 98.5%, 76% 100%, 72% 98.5%, 68% 100%, 64% 98.5%, 60% 100%, 56% 98.5%, 52% 100%, 48% 98.5%, 44% 100%, 40% 98.5%, 36% 100%, 32% 98.5%, 28% 100%, 24% 98.5%, 20% 100%, 16% 98.5%, 12% 100%, 8% 98.5%, 4% 100%, 0 98.5%)"
            : undefined,
        }}
      >
        {layout.headerStyle === "banner" ? (
          <div className="mb-2 bg-[oklch(0.2_0.01_95)] py-1 text-center text-[11px] font-bold tracking-widest text-[oklch(0.97_0.006_95)]">
            {layout.brandMark}
          </div>
        ) : layout.headerStyle === "compact" ? (
          <div className="mb-2 flex items-center justify-between border-b border-dashed border-current pb-1 text-[10px] font-bold tracking-[0.3em]">
            <span>{layout.brandMark}</span>
            <span>80mm</span>
          </div>
        ) : (
          <div className="mb-2 text-center text-[11px] font-bold tracking-widest">
            {layout.brandMark}
          </div>
        )}

        {layout.lines.map((line, i) => {
          if (line.kind === "divider")
            return (
              <div key={i} className="overflow-hidden whitespace-nowrap opacity-60">
                {divider}
              </div>
            );
          if (line.kind === "kv")
            return (
              <div key={i} className="flex justify-between gap-2">
                <span className="opacity-70">{line.left}</span>
                <span className="truncate text-right font-semibold">{line.right}</span>
              </div>
            );
          if (line.kind === "big")
            return (
              <div key={i} className="py-0.5 text-center text-sm font-bold tracking-wider">
                {line.value}
              </div>
            );
          if (line.kind === "small")
            return (
              <div key={i} className="break-all pt-1 text-[9px] opacity-70">
                {line.value}
              </div>
            );
          return (
            <div key={i} className="text-center">
              {line.value}
            </div>
          );
        })}

        {qr ? (
          <div className="mt-3 flex justify-center">
            <img
              src={qr}
              alt="QR Code de verificação do bilhete"
              width={layout.qrSize}
              height={layout.qrSize}
            />
          </div>
        ) : null}

        {layout.footer.length > 0 ? (
          <div className="mt-3 border-t border-dashed border-current pt-2 text-center text-[9px] opacity-70">
            {layout.footer.map((f, i) => (
              <div key={i}>{f}</div>
            ))}
          </div>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        Driver: {layout.driverName} · {layout.widthChars} colunas
      </p>
    </div>
  );
}
