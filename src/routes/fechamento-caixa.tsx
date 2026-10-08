import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Wallet, Users, ArrowUpRight, ArrowDownRight, Coins, RefreshCw, Calendar, Search } from "lucide-react";

export const Route = createFileRoute("/fechamento-caixa")({
  head: () => ({
    meta: [
      { title: "Fechamento de Caixa e Comissões — Duque Loterias" },
      { name: "description", content: "Balancete automatizado de prestação de contas de cambistas e gerentes." },
    ],
  }),
  component: FechamentoCaixaPage,
});

function formatarReal(valor: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);
}

function FechamentoCaixaPage() {
  const [buscaCambista, setBuscaCambista] = useState("");
  const [filtroDias, setFiltroDias] = useState<number>(0); // 0 = Hoje, 7 = Semana, 30 = Mês

  // 📊 CONSULTA FINANCEIRA: Varre os bilhetes agrupando as comissões por operador de rua
  const fechamentoQuery = useQuery({
    queryKey: ["banca-fechamento-caixa", filtroDias],
    refetchInterval: 15000, // Atualiza o caixa a cada 15 segundos sozinho
    queryFn: async () => {
      let dataLimite = new Date();
      dataInicio.setHours(0, 0, 0, 0);
      if (filtroDias > 0) {
        dataInicio.setDate(dataInicio.getDate() - filtroDias);
      }

      // Puxa as pules vendidas no intervalo escolhido
      const { data: tickets, error } = await supabase
        .from("tickets")
        .select("amount, commission_amount, net_amount, prize_won, cambista_usuario");

      if (error) throw error;

      const agrupado: Record<string, any> = {};
      let totalGeralBruto = 0;
      let totalGeralComissoes = 0;
      let totalGeralPremios = 0;

      (tickets ?? []).forEach((t: any) => {
        // Trata operadoras sem usuário preenchido como "Terminal POS"
        const usuario = t.cambista_usuario || "Terminal POS";
        const bruto = Number(t.amount || 0);
        const comissao = Number(t.commission_amount || 0);
        const premio = Number(t.prize_won || 0);
        const liquido = Number(t.net_amount || 0);

        totalGeralBruto += bruto;
        totalGeralComissoes += comissao;
        totalGeralPremios += premio;

        if (!agrupado[usuario]) {
          agrupado[usuario] = {
            usuario,
            vendasBrutas: 0,
            comissoesAcumuladas: 0,
            premiosPagos: 0,
            saldoCaixaBanca: 0,
            totalPules: 0
          };
        }

        agrupado[usuario].vendasBrutas += bruto;
        agrupado[usuario].comissoesAcumuladas += comissao;
        agrupado[usuario].premiosPagos += premio;
        // O que o cambista deve entregar = Venda Bruta - Comissão - Prêmios que ele já pagou na rua
        agrupado[usuario].saldoCaixaBanca += (bruto - comissao - premio);
        agrupado[usuario].totalPules++;
      });

      const listaCambistas = Object.values(agrupado);
      const totalGeralLiquido = totalGeralBruto - totalGeralComissoes - totalGeralPremios;

      return {
        listaCambistas,
        resumoGeral: {
          bruto: totalGeralBruto,
          comissoes: totalGeralComissoes,
          premios: totalGeralPremios,
          liquido: totalGeralLiquido
        }
      };
    }
  });

  const res = fechamentoQuery.data || {
    listaCambistas: [],
    resumoGeral: { bruto: 0, comissoes: 0, premios: 0, liquido: 0 }
  };

  // Filtro de pesquisa em tempo real por nome do cambista
  const cambistasFiltrados = res.listaCambistas.filter((c: any) =>
    c.usuario.toLowerCase().includes(buscaCambista.toLowerCase())
  );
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
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Período para Prestação de Contas</span>
          </div>
          
          <div className="flex items-center gap-1.5">
            {[
              { id: 0, label: "Fechamento de Hoje" },
              { id: 7, label: "Acumulado 7 Dias" },
              { id: 30, label: "Acumulado 30 Dias" }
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
              <RefreshCw className={`size-3.5 ${fechamentoQuery.isFetching ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* 📊 GRID FINANCEIRO PRINCIPAL: RESUMO CONSOLIDADO DO COFRE DA BANCA */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          
          {/* CARTÃO 1: ENTRADAS BRUTAS */}
          <div className="p-5 bg-card border rounded-xl space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Venda Bruta (Entradas)</span>
              <div className="p-2 bg-blue-500/10 rounded-lg text-blue-400">
                <Wallet className="size-4" />
              </div>
            </div>
            <div className="space-y-0.5">
              <h3 className="text-2xl font-bold tracking-tight font-mono text-blue-500">{formatarReal(res.resumoGeral.bruto)}</h3>
              <p className="text-[11px] text-muted-foreground">Total passado nas maquininhas</p>
            </div>
          </div>

          {/* CARTÃO 2: COMISSÕES RETIDAS PONTUALMENTE */}
          <div className="p-5 bg-card border rounded-xl space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Comissões (Retido na Rua)</span>
              <div className="p-2 bg-purple-500/10 rounded-lg text-purple-400">
                <Users className="size-4" />
              </div>
            </div>
            <div className="space-y-0.5">
              <h3 className="text-2xl font-bold tracking-tight font-mono text-purple-400">-{formatarReal(res.resumoGeral.comissoes)}</h3>
              <p className="text-[11px] text-muted-foreground">Dinheiro que já fica com os cambistas</p>
            </div>
          </div>

          {/* CARTÃO 3: SAÍDAS DE PRÊMIOS LIQUIDADOS */}
          <div className="p-5 bg-card border rounded-xl space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Prêmios Pagos (Saídas)</span>
              <div className="p-2 bg-orange-500/10 rounded-lg text-orange-400">
                <Coins className="size-4" />
              </div>
            </div>
            <div className="space-y-0.5">
              <h3 className="text-2xl font-bold tracking-tight font-mono text-orange-400">-{formatarReal(res.resumoGeral.premios)}</h3>
              <p className="text-[11px] text-muted-foreground">Total pago aos ganhadores da praça</p>
            </div>
          </div>

          {/* CARTÃO 4: LÍQUIDO FINAL PARA O COFRE (RECALCULADO) */}
          <div className={`p-5 border rounded-xl space-y-2 shadow-sm transition-colors ${
            res.resumoGeral.liquido >= 0 ? "bg-emerald-500/5 border-emerald-500/20" : "bg-rose-500/5 border-rose-500/20"
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Líquido Final a Receber</span>
              <div className={`p-2 rounded-lg ${
                res.resumoGeral.liquido >= 0 ? "bg-emerald-500/10 text-emerald-400" : "bg-rose-500/10 text-rose-400"
              }`}>
                {res.resumoGeral.liquido >= 0 ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" />}
              </div>
            </div>
            <div className="space-y-0.5">
              <h3 className={`text-2xl font-bold tracking-tight font-mono ${
                res.resumoGeral.liquido >= 0 ? "text-emerald-400" : "text-rose-400"
              }`}>
                {formatarReal(res.resumoGeral.liquido)}
              </h3>
              <p className="text-[11px] text-muted-foreground">Valor "limpo" que deve entrar no caixa central</p>
            </div>
          </div>

        </div>
        {/* 📋 LISTAGEM E DETALHAMENTO DE CONTAS POR CAMBISTA ATIVO */}
        <div className="p-5 bg-card border rounded-xl shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-3">
            <div className="flex items-center gap-1.5">
              <Users className="size-4 text-primary" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Prestação de Contas Individual por Ponto de Rua
              </h3>
            </div>
            
            {/* INPUT DE BUSCA INTERATIVA POR NOME DO CAMBISTA */}
            <div className="relative w-full sm:w-64">
              <Search className="size-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Pesquisar cambista..."
                className="w-full h-8 pl-9 pr-3 text-xs bg-background border rounded-lg focus:outline-none focus:border-primary/50 font-sans"
                value={buscaCambista}
                onChange={(e) => setBuscaCambista(e.target.value)}
              />
            </div>
          </div>

          {/* TABELA CONTÁBIL EXPANDIDA PARA MONITOR (DESKTOP) */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="text-[10px] uppercase font-bold text-muted-foreground border-b border-border pb-2 bg-muted/20">
                  <th className="p-3">Operador / Cambista</th>
                  <th className="p-3 text-center">Volumetria</th>
                  <th className="p-3 text-right">Venda Bruta</th>
                  <th className="p-3 text-right">Comissão (Rua)</th>
                  <th className="p-3 text-right">Prêmios Pagos</th>
                  <th className="p-3 text-right">Líquido a Entregar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40 font-mono">
                {cambistasFiltrados.map((cambista: any, index: number) => (
                  <tr key={index} className="hover:bg-muted/30 transition-colors">
                    <td className="p-3 font-sans font-bold text-primary flex items-center gap-2">
                      👤 {cambista.usuario}
                    </td>
                    <td className="p-3 text-center font-bold text-foreground/80">
                      {cambista.totalPules} pules
                    </td>
                    <td className="p-3 text-right text-blue-500 font-bold">
                      {formatarReal(cambista.vendasBrutas)}
                    </td>
                    <td className="p-3 text-right text-purple-400 font-bold">
                      {formatarReal(cambista.comissoesAcumuladas)}
                    </td>
                    <td className="p-3 text-right text-orange-400 font-bold">
                      {formatarReal(cambista.premiosPagos)}
                    </td>
                    <td className={`p-3 text-right font-black text-sm ${
                      cambista.saldoCaixaBanca >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}>
                      {formatarReal(cambista.saldoCaixaBanca)}
                    </td>
                  </tr>
                ))}

                {cambistasFiltrados.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-muted-foreground italic font-sans">
                      Nenhuma movimentação contábil registrada no período selecionado...
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </AppShell>
  );
}

export default FechamentoCaixaPage;