import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { requireStaff } from "@/lib/require-staff";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { cn } from "@/lib/utils";
import {
  Wallet,
  Users,
  ArrowUpRight,
  ArrowDownRight,
  Coins,
  RefreshCw,
  Calendar,
  Search,
} from "lucide-react";

export const Route = createFileRoute("/fechamento-caixa")({
  beforeLoad: requireStaff,
  head: () => ({
    meta: [
      { title: "Fechamento de Caixa e Comissões — Duque Loterias" },
      {
        name: "description",
        content: "Balancete automatizado de prestação de contas de cambistas e gerentes.",
      },
    ],
  }),
  component: FechamentoCaixaPage,
});

type CambistaResumo = {
  usuario: string;
  vendasBrutas: number;
  comissoesAcumuladas: number;
  premiosPagos: number;
  saldoCaixaBanca: number;
  totalPules: number;
};
type LinhaResumo = {
  linhaNome: string;
  vendasBrutas: number;
  comissoesAcumuladas: number;
  premiosPagos: number;
  saldoCaixaBanca: number;
  cambistas: Record<string, CambistaResumo>;
};
type RecolheResumo = {
  recolheNome: string;
  vendasBrutas: number;
  comissoesAcumuladas: number;
  premiosPagos: number;
  saldoCaixaBanca: number;
  linhas: Record<string, LinhaResumo>;
};

function formatarReal(valor: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);
}

function FechamentoCaixaPage() {
  const { isStaff } = useAuth();
  const [buscaCambista, setBuscaCambista] = useState("");
  const [filtroDias, setFiltroDias] = useState<number>(0); // 0 = Hoje, 7 = Semana, 30 = Mês

  // 📊 CONSULTA FINANCEIRA EVOLUÍDA: Agrupa o fechamento por Recolhes, Linhas e Cambistas
  const fechamentoQuery = useQuery({
    queryKey: ["banca-fechamento-caixa-hierarquico", filtroDias],
    enabled: isStaff,
    refetchInterval: 12000, // Atualiza a cada 12 segundos
    queryFn: async () => {
      const dataInicio = new Date();
      dataInicio.setHours(0, 0, 0, 0);
      if (filtroDias > 0) {
        dataInicio.setDate(dataInicio.getDate() - filtroDias);
      }

      // Puxa bilhetes com as amarrações do terminal, linha e recolhe
      const { data: tickets, error: errTk } = await supabase
        .from("tickets")
        .select("amount, commission_amount, net_amount, prize_won, cambista_usuario, terminal_id")
        .gte("created_at", dataInicio.toISOString());
      if (errTk) throw errTk;

      // Puxa as máquinas para saber a qual linha e recolhe elas pertencem atualmente
      const { data: terminals, error: errTerm } = await supabase
        .from("terminals")
        .select("id, code, linha_id, linhas(name, recolhe_id, recolhes(name))");
      if (errTerm) throw errTerm;

      const agrupado: Record<string, RecolheResumo> = {};
      let totalGeralBruto = 0;
      let totalGeralComissoes = 0;
      let totalGeralPremios = 0;

      (tickets ?? []).forEach((t) => {
        const bruto = Number(t.amount || 0);
        const comissao = Number(t.commission_amount || 0);
        const premio = Number(t.prize_won || 0);

        totalGeralBruto += bruto;
        totalGeralComissoes += comissao;
        totalGeralPremios += premio;

        // Encontra o mapa de gerência da máquina que bateu essa pule
        const termInfo = (terminals ?? []).find((m) => m.id === t.terminal_id);
        const linhaInfo = Array.isArray(termInfo?.linhas) ? termInfo.linhas[0] : termInfo?.linhas;
        const recolheInfo = Array.isArray(linhaInfo?.recolhes)
          ? linhaInfo.recolhes[0]
          : linhaInfo?.recolhes;
        const nomeRecolhe = recolheInfo?.name || "Gerência Avulsa / Sem Recolhe";
        const nomeLinha = linhaInfo?.name || "Ponto Avulso";
        const cambista = t.cambista_usuario || "Terminal POS";

        if (!agrupado[nomeRecolhe]) {
          agrupado[nomeRecolhe] = {
            recolheNome: nomeRecolhe,
            vendasBrutas: 0,
            comissoesAcumuladas: 0,
            premiosPagos: 0,
            saldoCaixaBanca: 0,
            linhas: {},
          };
        }

        if (!agrupado[nomeRecolhe].linhas[nomeLinha]) {
          agrupado[nomeRecolhe].linhas[nomeLinha] = {
            linhaNome: nomeLinha,
            vendasBrutas: 0,
            comissoesAcumuladas: 0,
            premiosPagos: 0,
            saldoCaixaBanca: 0,
            cambistas: {},
          };
        }

        if (!agrupado[nomeRecolhe].linhas[nomeLinha].cambistas[cambista]) {
          agrupado[nomeRecolhe].linhas[nomeLinha].cambistas[cambista] = {
            usuario: cambista,
            vendasBrutas: 0,
            comissoesAcumuladas: 0,
            premiosPagos: 0,
            saldoCaixaBanca: 0,
            totalPules: 0,
          };
        }

        // Soma os valores nas três camadas (Recolhe -> Linha -> Cambista)
        const alvos = [
          agrupado[nomeRecolhe],
          agrupado[nomeRecolhe].linhas[nomeLinha],
          agrupado[nomeRecolhe].linhas[nomeLinha].cambistas[cambista],
        ];

        alvos.forEach((alvo) => {
          alvo.vendasBrutas += bruto;
          alvo.comissoesAcumuladas += comissao;
          alvo.premiosPagos += premio;
          alvo.saldoCaixaBanca += bruto - comissao - premio;
        });

        agrupado[nomeRecolhe].linhas[nomeLinha].cambistas[cambista].totalPules++;
      });

      const totalGeralLiquido = totalGeralBruto - totalGeralComissoes - totalGeralPremios;

      return {
        estruturaRecolhes: Object.values(agrupado),
        resumoGeral: {
          bruto: totalGeralBruto,
          comissoes: totalGeralComissoes,
          premios: totalGeralPremios,
          liquido: totalGeralLiquido,
        },
      };
    },
  });

  const res = fechamentoQuery.data || {
    estruturaRecolhes: [],
    resumoGeral: { bruto: 0, comissoes: 0, premios: 0, liquido: 0 },
  };
  return (
    <AppShell
      title="Fechamento de Caixa e Comissões de Rua"
      subtitle="Balancete automatizado e prestação de contas de cambistas para gerentes"
    >
      <div className="space-y-6">
        {/* 🛠️ BARRA DE FILTROS SUPERIORES: SELEÇÃO DE PERÍODO CONTÁBIL */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-muted/40 border border-border/80 rounded-xl shadow-sm">
          <div className="flex items-center gap-2">
            <Calendar className="size-4 text-primary" />
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Período para Prestação de Contas
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {[
              { id: 0, label: "Fechamento de Hoje" },
              { id: 7, label: "Acumulado 7 Dias" },
              { id: 30, label: "Acumulado 30 Dias" },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                className={`h-8 text-xs font-bold uppercase tracking-wide px-4 rounded-md border transition-all ${
                  filtroDias === p.id
                    ? "bg-primary text-primary-foreground shadow-sm scale-[1.01]"
                    : "bg-background text-foreground hover:bg-muted/40"
                }`}
                onClick={() => setFiltroDias(p.id)}
              >
                {p.label}
              </button>
            ))}

            <button
              type="button"
              className="h-8 w-8 p-0 ml-2 flex items-center justify-center rounded-md hover:bg-muted/40 transition-colors"
              onClick={() => fechamentoQuery.refetch()}
            >
              <RefreshCw
                className={`size-3.5 ${fechamentoQuery.isFetching ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </div>

        {/* 📊 GRID FINANCEIRO PRINCIPAL: RESUMO CONSOLIDADO DO COFRE DA BANCA */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* CARTÃO 1: ENTRADAS BRUTAS */}
          <div className="p-5 bg-card border rounded-xl space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Venda Bruta (Entradas)
              </span>
              <div className="p-2 bg-blue-500/10 rounded-lg text-blue-400">
                <Wallet className="size-4" />
              </div>
            </div>
            <div className="space-y-0.5">
              <h3 className="text-2xl font-bold tracking-tight font-mono text-blue-500">
                {formatarReal(res.resumoGeral.bruto)}
              </h3>
              <p className="text-[11px] text-muted-foreground">Total passado nas maquininhas</p>
            </div>
          </div>

          {/* CARTÃO 2: COMISSÕES RETIDAS PONTUALMENTE */}
          <div className="p-5 bg-card border rounded-xl space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Comissões (Retido na Rua)
              </span>
              <div className="p-2 bg-purple-500/10 rounded-lg text-purple-400">
                <Users className="size-4" />
              </div>
            </div>
            <div className="space-y-0.5">
              <h3 className="text-2xl font-bold tracking-tight font-mono text-purple-400">
                -{formatarReal(res.resumoGeral.comissoes)}
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Dinheiro que já fica com os cambistas
              </p>
            </div>
          </div>

          {/* CARTÃO 3: SAÍDAS DE PRÊMIOS LIQUIDADOS */}
          <div className="p-5 bg-card border rounded-xl space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Prêmios Pagos (Saídas)
              </span>
              <div className="p-2 bg-orange-500/10 rounded-lg text-orange-400">
                <Coins className="size-4" />
              </div>
            </div>
            <div className="space-y-0.5">
              <h3 className="text-2xl font-bold tracking-tight font-mono text-orange-400">
                -{formatarReal(res.resumoGeral.premios)}
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Total pago aos ganhadores da praça
              </p>
            </div>
          </div>

          {/* CARTÃO 4: LÍQUIDO FINAL PARA O COFRE (RECALCULADO) */}
          <div
            className={`p-5 border rounded-xl space-y-2 shadow-sm transition-colors ${
              res.resumoGeral.liquido >= 0
                ? "bg-emerald-500/5 border-emerald-500/20"
                : "bg-rose-500/5 border-rose-500/20"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Líquido Final a Receber
              </span>
              <div
                className={`p-2 rounded-lg ${
                  res.resumoGeral.liquido >= 0
                    ? "bg-emerald-500/10 text-emerald-400"
                    : "bg-rose-500/10 text-rose-400"
                }`}
              >
                {res.resumoGeral.liquido >= 0 ? (
                  <ArrowUpRight className="size-4" />
                ) : (
                  <ArrowDownRight className="size-4" />
                )}
              </div>
            </div>
            <div className="space-y-0.5">
              <h3
                className={`text-2xl font-bold tracking-tight font-mono ${
                  res.resumoGeral.liquido >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {formatarReal(res.resumoGeral.liquido)}
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Valor "limpo" que deve entrar no caixa central
              </p>
            </div>
          </div>
        </div>
        {/* 📋 LISTAGEM EVOLUÍDA: ACERTO DE CONTAS ORGANIZADO POR RECOLHE, LINHA E CAMBISTA */}
        <div className="p-5 bg-card border rounded-xl shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-3">
            <div className="flex items-center gap-1.5">
              <Users className="size-4 text-primary" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Prestação de Contas Hierárquica (Recolhes & Linhas Duque Loterias)
              </h3>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="size-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filtrar por gerente / recolhe..."
                className="w-full h-8 pl-9 pr-3 text-xs bg-background border rounded-lg focus:outline-none focus:border-primary/50 font-sans"
                value={buscaCambista}
                onChange={(e) => setBuscaCambista(e.target.value)}
              />
            </div>
          </div>

          {/* LAÇO MESTRE: MAPEIA CADA RECOLHE CADASTRADO NO BANCO */}
          {(res.estruturaRecolhes ?? [])
            .filter((rec) => rec.recolheNome.toLowerCase().includes(buscaCambista.toLowerCase()))
            .map((rec, idxRec) => (
              <div
                key={idxRec}
                className="border border-border/60 rounded-xl overflow-hidden bg-muted/5 space-y-2 p-1"
              >
                {/* 👑 CABEÇALHO DO RECOLHE (GERENTE MASTER) */}
                <div className="bg-primary/5 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/40">
                  <span className="font-sans font-black text-sm text-primary uppercase tracking-wide">
                    🏢 {rec.recolheNome}
                  </span>
                  <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
                    <div>
                      <span className="text-muted-foreground">Venda Total:</span>{" "}
                      <span className="font-bold text-blue-500">
                        {formatarReal(rec.vendasBrutas)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Prêmios:</span>{" "}
                      <span className="font-bold text-orange-400">
                        {formatarReal(rec.premiosPagos)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Líquido Caixa:</span>{" "}
                      <span
                        className={cn(
                          "font-black",
                          rec.saldoCaixaBanca >= 0 ? "text-emerald-400" : "text-rose-400",
                        )}
                      >
                        {formatarReal(rec.saldoCaixaBanca)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 📍 SUB-LAÇO: MAPEIA AS LINHAS DAQUELE RECOLHE */}
                {Object.values(rec.linhas ?? {}).map((linha, idxLinha) => (
                  <div
                    key={idxLinha}
                    className="mx-2 my-2 bg-background border border-border/40 rounded-lg overflow-hidden shadow-sm"
                  >
                    {/* Linha Divisória de Identificação da Linha Física */}
                    <div className="bg-muted/30 px-3 py-1.5 flex items-center justify-between border-b border-border/20">
                      <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                        📍 {linha.linhaNome}
                      </span>
                      <span className="font-mono text-[11px] font-bold text-foreground/80">
                        Subtotal Linha:{" "}
                        <span className="text-emerald-500">
                          {formatarReal(linha.saldoCaixaBanca)}
                        </span>
                      </span>
                    </div>

                    {/* 👤 TABELA DETALHADA DOS CAMBISTAS PERTENCENTES A ESTA LINHA */}
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="text-[10px] uppercase font-bold text-muted-foreground/80 border-b border-border/20 bg-muted/5 font-sans">
                          <th className="p-2.5 pl-4">Cambista / Máquina</th>
                          <th className="p-2.5 text-center">Pules</th>
                          <th className="p-2.5 text-right">Venda Bruta</th>
                          <th className="p-2.5 text-right">Comissão</th>
                          <th className="p-2.5 text-right">Prêmios</th>
                          <th className="p-2.5 text-right pr-4">A Receber</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/20 font-mono">
                        {Object.values(linha.cambistas ?? {}).map((cambista, idxCam) => (
                          <tr key={idxCam} className="hover:bg-muted/10 transition-colors">
                            <td className="p-2.5 pl-4 font-sans font-bold text-foreground/90">
                              👤 {cambista.usuario}
                            </td>
                            <td className="p-2.5 text-center text-muted-foreground font-semibold">
                              {cambista.totalPules}
                            </td>
                            <td className="p-2.5 text-right text-blue-500 font-medium">
                              {formatarReal(cambista.vendasBrutas)}
                            </td>
                            <td className="p-2.5 text-right text-purple-400 font-medium">
                              {formatarReal(cambista.comissoesAcumuladas)}
                            </td>
                            <td className="p-2.5 text-right text-orange-400 font-medium">
                              {formatarReal(cambista.premiosPagos)}
                            </td>
                            <td
                              className={`p-2.5 text-right pr-4 font-black ${
                                cambista.saldoCaixaBanca >= 0 ? "text-emerald-400" : "text-rose-400"
                              }`}
                            >
                              {formatarReal(cambista.saldoCaixaBanca)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            ))}

          {/* SE NÃO HOUVER APURAÇÕES NO PERÍODO */}
          {(res.estruturaRecolhes ?? []).length === 0 && (
            <div className="py-8 text-center text-xs text-muted-foreground italic font-sans border border-dashed rounded-xl">
              Nenhuma movimentação contábil registrada no período selecionado para esta árvore de
              gerência...
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

export default FechamentoCaixaPage;
