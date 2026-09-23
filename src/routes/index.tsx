import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  Cpu,
  Database,
  Ticket as TicketIcon,
  Trophy,
  Wallet,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { StatusPill } from "@/components/StatusPill";
import { brl, dt, relative } from "@/lib/format";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Painel operacional — Sorteios Core" },
      {
        name: "description",
        content:
          "Visão geral da operação: terminais online, concursos abertos, bilhetes processados e valor movimentado.",
      },
      { property: "og:title", content: "Painel operacional — Sorteios Core" },
      {
        property: "og:description",
        content: "Terminais, concursos, bilhetes e saúde da plataforma em tempo quase real.",
      },
    ],
  }),
  component: Dashboard,
});

function useDashboard() {
  return useQuery({
    queryKey: ["dashboard"],
    refetchInterval: 15000,
    queryFn: async () => {
      const [terminals, draws, tickets, lastDraw] = await Promise.all([
        supabase.from("terminals").select("id,status"),
        supabase.from("draws").select("id,status"),
        supabase.from("tickets").select("amount,created_at"),
        supabase
          .from("draws")
          .select("code,drawn_at,result_hash,status")
          .eq("status", "DRAWN")
          .order("drawn_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      const t = terminals.data ?? [];
      const d = draws.data ?? [];
      const k = tickets.data ?? [];
      return {
        terminalsTotal: t.length,
        online: t.filter((x) => x.status === "ONLINE").length,
        offline: t.filter((x) => x.status === "OFFLINE").length,
        degraded: t.filter((x) => x.status === "DEGRADED").length,
        blocked: t.filter((x) => x.status === "BLOCKED").length,
        drawsOpen: d.filter((x) => x.status === "OPEN").length,
        drawsClosed: d.filter((x) => ["CLOSED", "CLOSING", "DRAWN"].includes(x.status)).length,
        ticketCount: k.length,
        volume: k.reduce((s, x) => s + Number(x.amount), 0),
        lastDraw: lastDraw.data,
        backendOk: !terminals.error && !draws.error,
      };
    },
  });
}

function Stat({
  label,
  value,
  hint,
  Icon,
}: {
  label: string;
  value: string;
  hint?: string;
  Icon: typeof Cpu;
}) {
  return (
    <div className="panel p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
        <Icon className="size-4 shrink-0 text-primary" aria-hidden />
      </div>
      <p className="stat-value mt-2 text-2xl font-semibold">{value}</p>
      {hint ? <p className="mt-1 truncate text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function Dashboard() {
  const { data, isLoading } = useDashboard();

  return (
    <AppShell
      title="Painel operacional"
      subtitle="Atualizado automaticamente a cada 15 segundos"
      actions={
        <Button asChild size="sm">
          <Link to="/pdv">Abrir PDV</Link>
        </Button>
      }
    >
      {isLoading || !data ? (
        <p className="text-sm text-muted-foreground">Carregando indicadores…</p>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat
              label="Terminais"
              value={String(data.terminalsTotal)}
              hint={`${data.online} online · ${data.offline} offline`}
              Icon={Cpu}
            />
            <Stat
              label="Concursos abertos"
              value={String(data.drawsOpen)}
              hint={`${data.drawsClosed} encerrados ou publicados`}
              Icon={Trophy}
            />
            <Stat
              label="Bilhetes processados"
              value={String(data.ticketCount)}
              hint="Somatório de todos os concursos"
              Icon={TicketIcon}
            />
            <Stat
              label="Valor movimentado"
              value={brl(data.volume)}
              hint="Registrado com hash de integridade"
              Icon={Wallet}
            />
          </div>

          <div className="grid gap-3 lg:grid-cols-3">
            <div className="panel p-5 lg:col-span-2">
              <h2 className="text-sm font-semibold">Saúde da malha de terminais</h2>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ["ONLINE", data.online],
                  ["DEGRADED", data.degraded],
                  ["OFFLINE", data.offline],
                  ["BLOCKED", data.blocked],
                ].map(([status, count]) => (
                  <div key={String(status)} className="rounded-lg border border-border p-3">
                    <StatusPill status={String(status)} />
                    <p className="stat-value mt-2 text-xl font-semibold">{String(count)}</p>
                  </div>
                ))}
              </div>
              <Button asChild variant="outline" size="sm" className="mt-4">
                <Link to="/terminals">Ver grade dos terminais</Link>
              </Button>
            </div>

            <div className="panel p-5">
              <h2 className="text-sm font-semibold">Último sorteio publicado</h2>
              {data.lastDraw ? (
                <div className="mt-3 space-y-2 text-sm">
                  <p className="font-mono text-primary">{data.lastDraw.code}</p>
                  <p className="text-muted-foreground">{dt(data.lastDraw.drawn_at)}</p>
                  <p className="break-all font-mono text-[11px] text-muted-foreground">
                    {data.lastDraw.result_hash?.slice(0, 40)}…
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {relative(data.lastDraw.drawn_at)}
                  </p>
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                  Nenhum sorteio publicado ainda.
                </p>
              )}
              <div className="mt-4 flex items-center gap-2 rounded-md border border-border bg-muted/40 p-3 text-xs">
                <Database className="size-4 shrink-0 text-primary" aria-hidden />
                <span>
                  Backend:{" "}
                  <strong className={data.backendOk ? "text-success" : "text-destructive"}>
                    {data.backendOk ? "operacional" : "indisponível"}
                  </strong>
                </span>
                <Activity className="ml-auto size-4 text-muted-foreground" aria-hidden />
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
