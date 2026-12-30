import { createFileRoute } from "@tanstack/react-router";
import { requireStaff } from "@/lib/require-staff";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Lock, Play, ShieldCheck, Timer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { StatusPill } from "@/components/StatusPill";
import { Button } from "@/components/ui/button";
import { brl, countdown, dt, friendlyError } from "@/lib/format";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/draws/$id")({
  beforeLoad: requireStaff,
  head: () => ({
    meta: [
      { title: "Motor de sorteio — Duque Loterias" },
      {
        name: "description",
        content:
          "Painel do motor de sorteio: travamento do concurso, hash dos bilhetes, geração do resultado e publicação auditável.",
      },
      { property: "og:title", content: "Motor de sorteio — Duque Loterias" },
      {
        property: "og:description",
        content: "Trave o concurso, gere o hash dos bilhetes e publique um resultado verificável.",
      },
    ],
  }),
  component: DrawEnginePage,
});

const FLOW = ["OPEN", "CLOSING", "CLOSED", "DRAWING", "DRAWN"] as const;

function DrawEnginePage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const { isAdmin, isStaff } = useAuth();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);

  const draw = useQuery({
    queryKey: ["draw", id],
    enabled: isStaff,
    refetchInterval: 8000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("draws")
        .select("*, lottery_types(code,name,engine)")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const tickets = useQuery({
    queryKey: ["draw-tickets", id],
    enabled: isStaff,
    refetchInterval: 8000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tickets")
        .select("id,ticket_number,amount,security_hash")
        .eq("draw_id", id);
      if (error) throw error;
      return data;
    },
  });

  const logs = useQuery({
    queryKey: ["draw-logs", id],
    enabled: isStaff,
    refetchInterval: 8000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audit_logs")
        .select("*")
        .eq("draw_id", id)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data;
    },
  });

  const useDrawMutation = (fn: "lock_draw" | "execute_draw", label: string) =>
    useMutation({
      mutationFn: async () => {
        const { error } = await supabase.rpc(fn, { _draw_id: id });
        if (error) throw error;
      },
      onSuccess: () => {
        toast.success(label);
        qc.invalidateQueries({ queryKey: ["draw", id] });
        qc.invalidateQueries({ queryKey: ["draw-logs", id] });
      },
      onError: (e: Error) => toast.error(friendlyError(e.message)),
    });

  const lock = useDrawMutation("lock_draw", "Concurso travado e hash dos bilhetes gerado");
  const execute = useDrawMutation("execute_draw", "Resultado gerado e publicado");

  const d = draw.data;
  const volume = (tickets.data ?? []).reduce((s, t) => s + Number(t.amount), 0);

  return (
    <AppShell
      title={d ? `Motor de sorteio — ${d.code}` : "Motor de sorteio"}
      subtitle="Travar → hash dos bilhetes → sortear → publicar"
      actions={
        isAdmin && d ? (
          <>
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              disabled={!["OPEN", "CLOSING"].includes(d.status) || lock.isPending}
              onClick={() => lock.mutate()}
            >
              <Lock className="size-3.5" aria-hidden /> Travar
            </Button>
            <Button
              size="sm"
              className="gap-1.5"
              disabled={d.status !== "CLOSED" || execute.isPending}
              onClick={() => execute.mutate()}
            >
              <Play className="size-3.5" aria-hidden /> Sortear
            </Button>
          </>
        ) : null
      }
    >
      {!d ? (
        <p className="text-sm text-muted-foreground">Carregando concurso…</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="space-y-4">
            <div className="panel p-5">
              <div className="flex flex-wrap items-center gap-2">
                {FLOW.map((step, i) => {
                  const reached = FLOW.indexOf(d.status as (typeof FLOW)[number]) >= i;
                  return (
                    <span key={step} className="flex items-center gap-2">
                      <span
                        className={
                          reached
                            ? "rounded-md bg-primary/15 px-2 py-1 text-xs font-medium text-primary"
                            : "rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground"
                        }
                      >
                        {step}
                      </span>
                      {i < FLOW.length - 1 ? (
                        <span className="text-muted-foreground">→</span>
                      ) : null}
                    </span>
                  );
                })}
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Info label="Modalidade" value={(d.lottery_types as { name: string }).name} />
                <Info label="Status" value={<StatusPill status={d.status} />} />
                <Info label="Fechamento" value={dt(d.close_at)} />
                <Info label="Sorteio previsto" value={dt(d.draw_at)} />
                <Info label="Bilhetes" value={String(tickets.data?.length ?? 0)} />
                <Info label="Valor" value={brl(volume)} />
              </div>

              <div className="mt-5 rounded-lg border border-border bg-muted/40 p-4">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Timer className="size-3.5" aria-hidden /> Contagem regressiva (informativa)
                </p>
                <p className="stat-value mt-1 font-mono text-3xl font-semibold text-primary">
                  {countdown(d.close_at, now)}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  A autoridade sobre o horário é o banco de dados, não este relógio.
                </p>
              </div>
            </div>

            <div className="panel p-5">
              <h2 className="text-sm font-semibold">Resultado</h2>
              {d.result ? (
                <pre className="mt-3 overflow-x-auto rounded-md bg-muted/50 p-3 font-mono text-xs">
                  {JSON.stringify(d.result, null, 2)}
                </pre>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                  Nenhum resultado gerado para este concurso.
                </p>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div className="panel space-y-3 p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <ShieldCheck className="size-4 text-primary" aria-hidden /> Evidências
              </h2>
              <Hash label="Hash do conjunto de bilhetes" value={d.tickets_hash} />
              <Hash label="Hash do resultado" value={d.result_hash} />
              <Info label="Travado em" value={dt(d.locked_at)} />
              <Info label="Sorteado em" value={dt(d.drawn_at)} />
              <p className="text-[11px] text-muted-foreground">
                O resultado publicado é imutável: qualquer tentativa de alteração é recusada pelo
                banco e registrada na auditoria.
              </p>
            </div>

            <div className="panel p-5">
              <h2 className="text-sm font-semibold">Log de auditoria</h2>
              <ul className="mt-3 space-y-2 text-xs">
                {(logs.data ?? []).map((l) => (
                  <li key={l.id} className="rounded-md border border-border p-2">
                    <p className="font-mono text-primary">{l.event_type}</p>
                    <p className="text-muted-foreground">{dt(l.created_at)}</p>
                  </li>
                ))}
                {(logs.data ?? []).length === 0 ? (
                  <li className="text-muted-foreground">Sem eventos registrados.</li>
                ) : null}
              </ul>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
      <div className="mt-1 truncate text-sm font-medium">{value}</div>
    </div>
  );
}

function Hash({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 break-all font-mono text-[11px]">{value ?? "—"}</p>
    </div>
  );
}
