import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Cpu, Trophy, Ticket as TicketIcon, Wallet, Coins, ShieldCheck, Users, Landmark } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { brl, dt } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Painel Central — Sorteios Core" },
      { name: "description", content: "Consolidação financeira global da banca e auditoria de caixas." },
    ],
  }),
  component: DashboardPage,
});

function Stat({ label, value, hint, Icon }: { label: string; value: string; hint: string; Icon: any }) {
  return (
    <div className="panel p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">{label}</p>
        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </div>
      <p className="stat-value mt-2 text-2xl font-bold text-foreground">{value}</p>
      <p className="mt-1 truncate text-[10px] text-muted-foreground">{hint}</p>
    </div>
  );
}

function DashboardPage() {
  const dashboard = useQuery({
    queryKey: ["admin-dashboard-metrics"],
    refetchInterval: 15000, // Atualiza o caixa sozinho a cada 15 segundos
    queryFn: async () => {
      const [terminals, draws, tickets, lastDraw, closureReport] = await Promise.all([
        supabase.from("terminals").select("id,status"),
        supabase.from("draws").select("id,status"),
        supabase.from("tickets").select("amount,commission_amount,net_amount,prize_won,created_at"),
        supabase
          .from("draws")
          .select("code,drawn_at,result,status")
          .eq("status", "DRAWN")
          .order("drawn_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        // Puxa a listagem ao vivo da View de prestação de contas que criamos
        supabase.from("view_cambistas_fechamento_diario").select("*")
      ]);
      
      const t = terminals.data ?? [];
      const d = draws.data ?? [];
      const k = tickets.data ?? [];
      const report = closureReport.data ?? [];
      
      const hoje = new Date().toISOString().split('T')[0];
      const ticketsHoje = k.filter(x => x.created_at?.startsWith(hoje));

      return {
        terminalsTotal: t.length,
        online: t.filter((x) => x.status === "ONLINE").length,
        offline: t.filter((x) => x.status === "OFFLINE").length,
        drawsOpen: d.filter((x) => x.status === "OPEN").length,
        drawsClosed: d.filter((x) => ["CLOSED", "CLOSING", "DRAWN"].includes(x.status)).length,
        ticketCount: ticketsHoje.length,
        
        volume: ticketsHoje.reduce((s, x) => s + Number(x.amount || 0), 0),
        commissions: ticketsHoje.reduce((s, x) => s + Number(x.commission_amount || 0), 0),
        prizesPaid: k.reduce((s, x) => s + Number(x.prize_won || 0), 0),
        netVolume: ticketsHoje.reduce((s, x) => s + Number(x.net_amount || 0), 0),
        
        lastDraw: lastDraw.data,
        cambistasReport: report
      };
    },
  });

  const { data, isLoading } = dashboard;

  if (isLoading || !data) {
    return (
      <AppShell title="Carregando Painel..." subtitle="Consolidando saldos de rede...">
        <div className="flex items-center justify-center pt-24 text-sm text-muted-foreground italic">
          Sincronizando dezenas, comissões e fechamentos de caixa...
        </div>
      </AppShell>
    );
  }
  return (
    <AppShell
      title="Painel Central de Monitoramento"
      subtitle="Auditoria financeira global, acompanhamento de extrações e prestação de contas de rua ao vivo."
    >
      <div className="space-y-5">
        {/* FILA DE INDICADORES DE BALANÇO DE CAIXA DE HOJE */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <Stat
            label="Terminais"
            value={String(data.terminalsTotal)}
            hint={`${data.online} online · ${data.terminalsTotal - data.online} offline`}
            Icon={Cpu}
          />
          <Stat
            label="Concursos"
            value={String(data.drawsOpen)}
            hint={`${data.drawsClosed} encerrados`}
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
          {/* CARTÃO OPERACIONAL DE HISTÓRICO DE PRÊMIOS PAGOS DIRETO DO BANCO */}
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

        <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
          <div className="space-y-4">
            {/* NOVO CARD PRINCIPAL: PRESTAÇÃO DE CONTAS E FECHAMENTO DE CAIXA INDIVIDUAL */}
            <div className="panel space-y-4 p-5">
              <div className="flex items-center justify-between border-b pb-2 border-border/60">
                <h3 className="text-sm font-bold flex items-center gap-2 text-foreground">
                  <Landmark className="size-4 text-emerald-500" /> Balanço Diário e Prestação de Contas (Cambistas)
                </h3>
                <span className="text-[10px] font-bold bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                  Fiel às Regras
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-muted-foreground uppercase tracking-wider border-b border-border">
                    <tr>
                      <th className="py-2">Operador (Login)</th>
                      <th className="py-2 text-center">Máquina POS</th>
                      <th className="py-2 text-right">Vendas Brutas (R$)</th>
                      <th className="py-2 text-right">Comissões (R$)</th>
                      <th className="py-2 text-right">Prêmios Pagos (R$)</th>
                      <th className="py-2 text-right font-bold text-emerald-500">Saldo Líquido (R$)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60 font-mono">
                    {data.cambistasReport.map((c: any) => {
                      const devePagar = Number(c.saldo_liquido_banca || 0);
                      return (
                        <tr key={c.cambista_id} className="hover:bg-muted/30">
                          <td className="py-3 font-sans font-bold text-foreground">
                            {c.cambista_nome} <span className="text-xs text-muted-foreground font-mono font-normal">({c.cambista_login})</span>
                          </td>
                          <td className="py-3 text-center text-muted-foreground">{c.terminal_codigo}</td>
                          <td className="py-3 text-right text-foreground">{brl(c.total_vendas_bruto)}</td>
                          <td className="py-3 text-right text-amber-600">-{brl(c.total_comissoes)}</td>
                          <td className="py-3 text-right text-rose-500">-{brl(c.total_premios_pagos)}</td>
                          <td className={cn(
                            "py-3 text-right font-bold text-sm",
                            devePagar >= 0 ? "text-emerald-600" : "text-rose-600"
                          )}>
                            {brl(devePagar)}
                          </td>
                        </tr>
                      );
                    })}
                    {data.cambistasReport.length === 0 && (
                      <tr>
                        <td colSpan={6} className="text-center py-6 text-muted-foreground italic font-sans">
                          Nenhuma movimentação de cambistas registrada hoje.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="text-[10px] text-muted-foreground italic font-sans">
                * O Saldo Líquido é calculado automaticamente deduzindo as comissões retidas e os prêmios que o cambista pagou direto na máquina hoje.
              </p>
            </div>
          </div>

          {/* COLUNA DIREITA — ÚLTIMO CONCURSO */}
          <div className="space-y-4">
            <div className="panel space-y-4 p-5">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" /> Último Resultado Publicado
              </h3>
              
              {data.lastDraw ? (
                <div className="space-y-3">
                  <div className="rounded-lg border bg-muted/30 p-3 text-center">
                    <p className="text-xs font-bold text-muted-foreground uppercase">Concurso {data.lastDraw.code}</p>
                    <p className="mt-2 font-mono text-lg font-bold text-primary tracking-wide">
                      {data.lastDraw.result || "EXTRAÇÃO VAZIA"}
                    </p>
                  </div>
                  <p className="text-[10px] text-muted-foreground text-center">
                    Apurado automaticamente em: {data.lastDraw.drawn_at ? dt(data.lastDraw.drawn_at) : "—"}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground italic text-center py-4">
                  Aguardando a primeira extração do dia...
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default DashboardPage;
