import { cn } from "@/lib/utils";
import { CheckCircle2, CircleSlash, AlertTriangle, Lock, Clock, Wifi, WifiOff } from "lucide-react";

type Tone = "success" | "warning" | "danger" | "muted" | "info";

const TONE: Record<Tone, string> = {
  success: "bg-success/12 text-success border-success/30",
  warning: "bg-warning/12 text-warning border-warning/30",
  danger: "bg-destructive/12 text-destructive border-destructive/30",
  muted: "bg-muted text-muted-foreground border-border",
  info: "bg-info/12 text-info border-info/30",
};

const MAP: Record<string, { tone: Tone; label: string; Icon: typeof Wifi }> = {
  ONLINE: { tone: "success", label: "Online", Icon: Wifi },
  OFFLINE: { tone: "muted", label: "Offline", Icon: WifiOff },
  DEGRADED: { tone: "warning", label: "Instável", Icon: AlertTriangle },
  BLOCKED: { tone: "danger", label: "Bloqueado", Icon: Lock },
  OPEN: { tone: "success", label: "Aberto", Icon: CheckCircle2 },
  CLOSING: { tone: "warning", label: "Em fechamento", Icon: Clock },
  CLOSED: { tone: "info", label: "Travado", Icon: Lock },
  DRAWING: { tone: "warning", label: "Sorteando", Icon: Clock },
  DRAWN: { tone: "success", label: "Publicado", Icon: CheckCircle2 },
  CANCELLED: { tone: "danger", label: "Cancelado", Icon: CircleSlash },
  ISSUED: { tone: "info", label: "Emitido", Icon: CheckCircle2 },
  WINNER: { tone: "success", label: "Premiado", Icon: CheckCircle2 },
  LOSER: { tone: "muted", label: "Não premiado", Icon: CircleSlash },
};

export function StatusPill({ status, className }: { status: string; className?: string }) {
  const meta = MAP[status] ?? { tone: "muted" as Tone, label: status, Icon: CircleSlash };
  const { Icon } = meta;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium",
        TONE[meta.tone],
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {meta.label}
    </span>
  );
}
