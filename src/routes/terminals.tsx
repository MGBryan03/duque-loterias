import { createFileRoute } from "@tanstack/react-router";
import { requireStaff } from "@/lib/require-staff";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Printer, Signal } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { StatusPill } from "@/components/StatusPill";
import { Button } from "@/components/ui/button";
import { dt, friendlyError, relative } from "@/lib/format";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/terminals")({
  beforeLoad: requireStaff,
  head: () => ({
    meta: [
      { title: "Terminais POS — Duque Loterias" },
      {
        name: "description",
        content:
          "Grade de monitoramento dos terminais POS: status, latência, heartbeat, versão e impressora.",
      },
      { property: "og:title", content: "Terminais POS — Duque Loterias" },
      {
        property: "og:description",
        content: "Monitore status, latência e impressora de cada terminal da operação.",
      },
    ],
  }),
  component: TerminalsPage,
});

function TerminalsPage() {
  const qc = useQueryClient();
  const { isAdmin, isStaff } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ["terminals"],
    enabled: isStaff,
    refetchInterval: 10000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("terminals")
        .select("*, retailers(name)")
        .order("code");
      if (error) throw error;
      return data;
    },
  });

  const heartbeat = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("terminal_heartbeat", {
        _terminal_id: id,
        _latency_ms: 40 + Math.floor(Math.random() * 300),
        _printer_status: "READY",
        _app_version: "2.0.0",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Heartbeat registrado");
      qc.invalidateQueries({ queryKey: ["terminals"] });
    },
    onError: (e: Error) => toast.error(friendlyError(e.message)),
  });

  const toggleBlock = useMutation({
    mutationFn: async ({ id, blocked }: { id: string; blocked: boolean }) => {
      const { error } = await supabase.rpc("set_terminal_status", {
        _terminal_id: id,
        _status: blocked ? "OFFLINE" : "BLOCKED",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Status atualizado");
      qc.invalidateQueries({ queryKey: ["terminals"] });
    },
    onError: (e: Error) => toast.error(friendlyError(e.message)),
  });

  return (
    <AppShell
      title="Terminais POS"
      subtitle="Grade de monitoramento com heartbeat, latência e impressora"
    >
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando terminais…</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {(data ?? []).map((t) => (
            <div key={t.id} className="panel p-4">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <div className="min-w-0">
                  <p className="truncate font-mono text-sm font-semibold">{t.code}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {(t.retailers as { name: string } | null)?.name ?? "—"}
                  </p>
                </div>
                <StatusPill status={t.status} />
              </div>

              <dl className="mt-3 space-y-1 text-xs">
                <Row label="Último heartbeat" value={relative(t.last_seen_at)} />
                <Row label="Latência" value={t.latency_ms ? `${t.latency_ms} ms` : "—"} />
                <Row label="Última venda" value={relative(t.last_sale_at)} />
                <Row
                  label="Versão"
                  value={`${t.app_version ?? "—"} / fw ${t.firmware_version ?? "—"}`}
                />
                <Row label="SDK" value={t.sdk_code} />
                <Row label="Impressora" value={t.printer_status} />
              </dl>

              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => heartbeat.mutate(t.id)}
                >
                  <Signal className="size-3.5" aria-hidden /> Heartbeat
                </Button>
                {isAdmin ? (
                  <Button
                    size="sm"
                    variant={t.status === "BLOCKED" ? "secondary" : "destructive"}
                    onClick={() =>
                      toggleBlock.mutate({ id: t.id, blocked: t.status === "BLOCKED" })
                    }
                  >
                    {t.status === "BLOCKED" ? "Desbloquear" : "Bloquear"}
                  </Button>
                ) : null}
              </div>

              <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Printer className="size-3.5" aria-hidden />
                Criado em {dt(t.created_at)}
              </p>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="truncate text-right font-medium">{value}</dd>
    </div>
  );
}
