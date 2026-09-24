import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  Cpu,
  Database,
  Ticket as TicketIcon,
  Trophy,
  Wallet,
  Percent,
  Coins,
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
        // Adicionamos a busca pela nova coluna prize_won do banco de dados
        supabase.from("tickets").select("amount,commission_amount,net_amount,prize_won,created_at"),
        supabase
          .from("draws")
          .select("code,drawn_at,hash_resultado,result,status")
          .eq("status", "DRAWN")
          .order("drawn_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      
      const t = terminals.data ?? [];
      const d = draws.data ?? [];
      const k = tickets.data ?? [];
      
      // Filtra os bilhetes feitos estritamente hoje para os cartões do topo
      const hoje = new Date().toISOString().split('T')[0];
      const ticketsHoje = k.filter(x => x.created_at?.startsWith(hoje));

      return {
        terminalsTotal: t.length,
        online: t.filter((x) => x.status === "ONLINE").length,
        offline: t.filter((x) => x.status === "OFFLINE").length,
        degraded: t.filter((x) => x.status === "DEGRADED").length,
        blocked: t.filter((x) => x.status === "BLOCKED").length,
        drawsOpen: d.filter((x) => x.status === "OPEN").length,
        drawsClosed: d.filter((x) => ["CLOSED", "CLOSING", "DRAWN"].includes(x.status)).length,
        ticketCount: ticketsHoje.length,
        
        // Consolidações matemáticas de hoje para os gráficos
        volume: ticketsHoje.reduce((s, x) => s + Number(x.amount || 0), 0),
        commissions: ticketsHoje.reduce((s, x) => s + Number(x.commission_amount || 0), 0),
        prizesPaid: k.reduce((s, x) => s + Number(x.prize_won || 0), 0), // Prêmios acumulados pagos
        netVolume: ticketsHoje.reduce((s, x) => s + Number(x.net_amount || 0), 0),
        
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
          {/* EXPANDIMOS O GRID DE CARDS SUPERIORES PARA INTEGRAR AS COMISSÕES E RELATÓRIOS LÍQUIDOS */}
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
            <Stat
              label="Terminais"
              value={String(data.terminalsTotal)}
              hint={`${data.online} online · ${data.offline} offline`}
              Icon={Cpu}
            />
            <Stat
              label="Concursos"
              value={String(data.drawsOpen)}
              hint={`${data.drawsClosed} sorteados`}
              Icon={Trophy}
            />
            <Stat
              label="Bilhetes Hoje"
              value={String(data.ticketCount)}
              hint="Emitidos na rede hoje"
              Icon={TicketIcon}
            />
            <Stat
              label="Volume Bruto"
              value={brl(data.volume)}
              hint="Entrada bruta de hoje"
              Icon={Wallet}
            />
            {/* NOVO CARTÃO OPERACIONAL DE HISTÓRICO DE PRÊMIOS PAGOS DIRETO DO BANCO */}
            <div className="panel p-4 border border-rose-500/20 bg-rose-500/5">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs uppercase tracking-wider text-rose-500 font-bold">Prêmios Pagos</p>
                <Trophy className="size-4 shrink-0 text-rose-500" aria-hidden />
              </div>
              <p className="stat-value mt-2 text-2xl font-bold text-rose-500">{brl(data.prizesPaid)}</p>
              <p className="mt-1 truncate text-[10px] text-muted-foreground">Saída enviada aos terminais</p>
            </div>
            {/* INDICADOR CALIBRADO DO LUCRO LÍQUIDO REAL RETIDO PELA BANCA PARCEIRA */}
            <div className="panel p-4 border border-emerald-500/20 bg-emerald-500/5">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs uppercase tracking-wider text-emerald-500 font-bold">Lucro Líquido</p>
                <Coins className="size-4 shrink-0 text-emerald-500" aria-hidden />
              </div>
              <p className="stat-value mt-2 text-2xl font-bold text-emerald-500">{brl(data.netVolume - data.prizesPaid)}</p>
              <p className="mt-1 truncate text-[10px] text-muted-foreground">Descontado taxas e prêmios</p>
            </div>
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
                  <p className="font-mono text-primary font-bold">{data.lastDraw.code}</p>
                  {/* EXIBIÇÃO CLARA E DIRETA DAS DEZENAS OFICIAIS DO RESULTADO NO PAINEL */}
                  <div className="my-1 rounded bg-muted p-2 text-center font-mono text-xs font-bold text-emerald-500 border border-emerald-500/10">
                    Resultado: {data.lastDraw.result || "Apurado"}
                  </div>
                  <p className="text-muted-foreground text-xs">{dt(data.lastDraw.drawn_at)}</p>
                  <p className="break-all font-mono text-[9px] text-muted-foreground opacity-70">
                    Hash: {data.lastDraw.hash_resultado ? data.lastDraw.hash_resultado.slice(0, 40) : "—"}…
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
