import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { requireStaff } from "@/lib/require-staff";
import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import {
  ChevronLeft,
  ChevronRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  TrendingUp,
  DollarSign,
  Percent,
  ArrowUpRight,
} from "lucide-react";

export const Route = createFileRoute("/financeiro-historico")({
  beforeLoad: requireStaff,
  head: () => ({
    meta: [
      { title: "Histórico de Ganhos Expandido — Duque Loterias" },
      {
        name: "description",
        content:
          "Gráficos de desempenho e volumetria financeira contábil em tela cheia para computador.",
      },
    ],
  }),
  component: FinanceiroHistoricoPage,
});

type FiltroUberAvançado = "DIARIO" | "SEMANAL" | "MENSAL" | "TRIMESTRAL" | "SEMESTRAL" | "ANUAL";

function formatarReal(valor: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);
}

function FinanceiroHistoricoPage() {
  const { isStaff } = useAuth();
  const [visao, setVisao] = useState<FiltroUberAvançado>("SEMANAL");
  const [deslocamento, setDeslocamento] = useState<number>(0);

  // 🕒 CALCULADORA DE CALENDÁRIO NACIONAL REVERSO POR ABAS
  const datasIntervalo = useMemo(() => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    if (visao === "DIARIO") {
      const diaAlvo = new Date(hoje);
      diaAlvo.setDate(hoje.getDate() + deslocamento);
      const fimDia = new Date(diaAlvo);
      fimDia.setHours(23, 59, 59, 999);
      return { inicio: diaAlvo, fim: fimDia };
    }

    if (visao === "SEMANAL") {
      const diaAtual = hoje.getDay();
      const distanciaSegunda = diaAtual === 0 ? -6 : 1 - diaAtual;
      const segundaFeira = new Date(hoje);
      segundaFeira.setDate(hoje.getDate() + distanciaSegunda + deslocamento * 7);
      const domingo = new Date(segundaFeira);
      domingo.setDate(segundaFeira.getDate() + 6);
      domingo.setHours(23, 59, 59, 999);
      return { inicio: segundaFeira, fim: domingo };
    }

    // Visões de meses com deslocamento multiplicador
    let multiplicadorMeses = 1;
    if (visao === "TRIMESTRAL") multiplicadorMeses = 3;
    if (visao === "SEMESTRAL") multiplicadorMeses = 6;
    if (visao === "ANUAL") multiplicadorMeses = 12;

    const primeiroDoMes = new Date(
      hoje.getFullYear(),
      hoje.getMonth() + deslocamento * multiplicadorMeses,
      1,
      0,
      0,
      0,
      0,
    );
    const ultimoDoMes = new Date(
      hoje.getFullYear(),
      hoje.getMonth() + deslocamento * multiplicadorMeses + multiplicadorMeses,
      0,
      23,
      59,
      59,
      999,
    );
    return { inicio: primeiroDoMes, fim: ultimoDoMes };
  }, [visao, deslocamento]);

  const textoCabecalhoPeriodo = useMemo(() => {
    const opcoes: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
    if (visao === "DIARIO")
      return datasIntervalo.inicio
        .toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })
        .toUpperCase();
    if (visao === "SEMANAL")
      return `${datasIntervalo.inicio.toLocaleDateString("pt-BR", opcoes)} - ${datasIntervalo.fim.toLocaleDateString("pt-BR", opcoes)}`;
    if (visao === "MENSAL")
      return datasIntervalo.inicio
        .toLocaleDateString("pt-BR", { month: "long", year: "numeric" })
        .toUpperCase();
    return `${datasIntervalo.inicio.toLocaleDateString("pt-BR", { month: "short", year: "numeric" })} - ${datasIntervalo.fim.toLocaleDateString("pt-BR", { month: "short", year: "numeric" })}`.toUpperCase();
  }, [datasIntervalo, visao]);

  const historicoQuery = useQuery({
    queryKey: ["banca-historico-uber-desktop", visao, deslocamento],
    enabled: isStaff,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tickets")
        .select("amount, prize_won, status, created_at")
        .gte("created_at", datasIntervalo.inicio.toISOString())
        .lte("created_at", datasIntervalo.fim.toISOString());

      if (error) throw error;

      // Monta barras dinâmicas para preencher o gráfico de tela cheia do PC
      let divisõesGrafico = 7;
      if (visao === "DIARIO") divisõesGrafico = 24; // Gráfico por horas do dia
      if (visao === "TRIMESTRAL") divisõesGrafico = 3;
      if (visao === "SEMESTRAL") divisõesGrafico = 6;
      if (visao === "ANUAL") divisõesGrafico = 12; // Gráfico por meses do ano

      const valoresGrafico = Array(divisõesGrafico).fill(0);
      let faturamentoTotal = 0;
      let saídasPremios = 0;
      let totalApostas = 0;
      let totalGanhas = 0;

      (data ?? []).forEach((t) => {
        const valor = Number(t.amount || 0);
        const premio = Number(t.prize_won || 0);
        faturamentoTotal += valor;
        saídasPremios += premio;
        totalApostas++;

        if (t.status === "GANHOU" || t.status === "PREMIADO" || premio > 0) totalGanhas++;

        const dataAposta = new Date(t.created_at);

        // Aloca os valores nas colunas certas do PC baseado na granularidade do tempo
        if (visao === "SEMANAL") {
          let idx = dataAposta.getDay() - 1;
          if (idx === -1) idx = 6;
          if (idx >= 0 && idx < 7) valoresGrafico[idx] += valor;
        } else if (visao === "DIARIO") {
          const hora = dataAposta.getHours();
          if (hora >= 0 && hora < 24) valoresGrafico[hora] += valor;
        } else if (visao === "ANUAL") {
          const mes = dataAposta.getMonth();
          if (mes >= 0 && mes < 12) valoresGrafico[mes] += valor;
        } else {
          // Para trimestral/semestral distribui por partes proporcionais na tela
          valoresGrafico[0] += valor;
        }
      });

      const maiorValorDia = Math.max(...valoresGrafico, 1);
      const lucroLiquido = faturamentoTotal - saídasPremios;
      const margemLucro = faturamentoTotal > 0 ? (lucroLiquido / faturamentoTotal) * 100 : 0;

      return {
        valoresGrafico,
        maiorValorDia,
        faturamentoTotal,
        saídasPremios,
        lucroLiquido,
        totalApostas,
        totalGanhas,
        margemLucro,
      };
    },
  });

  const h = historicoQuery.data || {
    valoresGrafico: Array(7).fill(0),
    maiorValorDia: 1,
    faturamentoTotal: 0,
    saídasPremios: 0,
    lucroLiquido: 0,
    totalApostas: 0,
    totalGanhas: 0,
    margemLucro: 0,
  };

  // 🤖 CONSULTA ADICIONADA: Busca todas as máquinas e calcula o faturamento individual de cada uma no período
  const terminaisStatsQuery = useQuery({
    queryKey: ["banca-historico-terminais", visao, deslocamento],
    enabled: isStaff,
    queryFn: async () => {
      // 1. Puxa todos os terminais cadastrados no sistema
      const { data: terminals, error: errT } = await supabase
        .from("terminals")
        .select("id, code, name, sdk_code");
      if (errT) throw errT;

      // 2. Puxa os bilhetes emitidos dentro do intervalo de tempo selecionado nas abas
      const { data: tickets, error: errTk } = await supabase
        .from("tickets")
        .select("amount, prize_won, terminal_id, status")
        .gte("created_at", datasIntervalo.inicio.toISOString())
        .lte("created_at", datasIntervalo.fim.toISOString());
      if (errTk) throw errTk;

      // 3. Cruza os dados criando o balancete individual de cada máquina automaticamente
      const resultadoMapeado = (terminals ?? []).map((term) => {
        let faturamento = 0;
        let premios = 0;
        let vendasContador = 0;

        (tickets ?? []).forEach((tick) => {
          if (tick.terminal_id === term.id) {
            faturamento += Number(tick.amount || 0);
            premios += Number(tick.prize_won || 0);
            vendasContador++;
          }
        });

        return {
          id: term.id,
          code: term.code,
          name: term.name || "Aparelho POS",
          sdk: term.sdk_code || "MÁQUINA",
          faturamento,
          premios,
          lucroLiquido: faturamento - premios,
          totalVendas: vendasContador,
        };
      });

      // Ordena colocando as máquinas que mais faturaram no topo da lista
      return resultadoMapeado.sort((a, b) => b.faturamento - a.faturamento);
    },
  });

  const listaTerminais = terminaisStatsQuery.data || [];

  return (
    <AppShell
      title="Histórico de Ganhos Acumulados"
      subtitle="Acompanhamento e volumetria gerencial de faturamento em tela cheia para computador"
    >
      <div className="space-y-6">
        {/* 🛠️ BARRA DE FILTROS SUPERIORES: 6 PERÍODOS INTERATIVOS ESTILO UBER DESKTOP */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-4 bg-muted/40 border border-border/80 rounded-xl shadow-sm">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Calendar className="size-4 text-primary" />
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Período Selecionado:
              </span>
            </div>

            {/* CONTROLE DE PAGINAÇÃO DIRETAL (< E >) */}
            <div className="flex items-center gap-3 bg-background border border-border px-3 py-1 rounded-lg shadow-sm">
              <button
                type="button"
                className="p-1 hover:bg-muted rounded text-neutral-300 transition-colors"
                onClick={() => setDeslocamento((prev) => prev - 1)}
              >
                <ChevronLeft className="size-4" />
              </button>
              <h2 className="text-xs font-black tracking-wide font-sans text-center min-w-[140px]">
                {textoCabecalhoPeriodo}
              </h2>
              <button
                type="button"
                className={`p-1 hover:bg-muted rounded text-neutral-300 transition-colors ${
                  deslocamento >= 0 ? "opacity-30 pointer-events-none" : ""
                }`}
                onClick={() => setDeslocamento((prev) => prev + 1)}
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>

          {/* ABAS SELETORAS DE GRULARIDADE EXPANDIDAS */}
          <div className="grid grid-cols-3 sm:flex items-center gap-1.5">
            {[
              { id: "DIARIO", label: "Diário" },
              { id: "SEMANAL", label: "Semanal" },
              { id: "MENSAL", label: "Mensal" },
              { id: "TRIMESTRAL", label: "Trimestral" },
              { id: "SEMESTRAL", label: "Semestral" },
              { id: "ANUAL", label: "Anual" },
            ].map((p) => (
              <Button
                key={p.id}
                size="sm"
                variant={visao === p.id ? "default" : "outline"}
                className={`h-8 text-xs font-bold uppercase tracking-wide px-4 rounded-md border transition-all ${
                  visao === p.id
                    ? "bg-primary text-primary-foreground shadow-sm scale-[1.02]"
                    : "bg-background text-foreground hover:bg-muted/40"
                }`}
                onClick={() => {
                  setVisao(p.id as FiltroUberAvançado);
                  setDeslocamento(0);
                }}
              >
                {p.label}
              </Button>
            ))}
          </div>
        </div>
        {/* 📊 GRID DE CARTÕES DE INDICADORES FINANCEIROS DISTRIBUÍDOS */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* VOLUME BRUTO */}
          <div className="p-5 bg-card border rounded-xl space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Volume Bruto (Entradas)
              </span>
              <div className="p-2 bg-blue-500/10 rounded-lg text-blue-400">
                <DollarSign className="size-4" />
              </div>
            </div>
            <div className="space-y-0.5">
              <h3 className="text-2xl font-bold tracking-tight font-mono text-blue-500">
                {formatarReal(h.faturamentoTotal)}
              </h3>
              <p className="text-[11px] text-muted-foreground">Total bruto arrecadado no período</p>
            </div>
          </div>

          {/* PRÊMIOS PAGOS */}
          <div className="p-5 bg-card border rounded-xl space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Prêmios Pagos (Saídas)
              </span>
              <div className="p-2 bg-orange-500/10 rounded-lg text-orange-400">
                <BarChart3 className="size-4" />
              </div>
            </div>
            <div className="space-y-0.5">
              <h3 className="text-2xl font-bold tracking-tight font-mono text-orange-400">
                -{formatarReal(h.saídasPremios)}
              </h3>
              <p className="text-[11px] text-muted-foreground">Total liquidado para ganhadores</p>
            </div>
          </div>

          {/* LUCRO REAL LÍQUIDO */}
          <div
            className={`p-5 border rounded-xl space-y-2 shadow-sm transition-colors ${
              h.lucroLiquido >= 0
                ? "bg-emerald-500/5 border-emerald-500/20"
                : "bg-rose-500/5 border-rose-500/20"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Ganhos Líquidos Finais
              </span>
              <div
                className={`p-2 rounded-lg ${
                  h.lucroLiquido >= 0
                    ? "bg-emerald-500/10 text-emerald-400"
                    : "bg-rose-500/10 text-rose-400"
                }`}
              >
                <ArrowUpRight className="size-4" />
              </div>
            </div>
            <div className="space-y-0.5">
              <h3
                className={`text-2xl font-bold tracking-tight font-mono ${
                  h.lucroLiquido >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {formatarReal(h.lucroLiquido)}
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Balanço líquido real retido pela banca
              </p>
            </div>
          </div>

          {/* MARGEM DE RETENÇÃO */}
          <div className="p-5 bg-card border rounded-xl space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Margem GGR (Retenção)
              </span>
              <div className="p-2 bg-purple-500/10 rounded-lg text-purple-400">
                <Percent className="size-4" />
              </div>
            </div>
            <div className="space-y-0.5">
              <h3 className="text-2xl font-bold tracking-tight font-mono text-purple-400">
                {h.margemLucro.toFixed(2)}%
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Porcentagem líquida final guardada
              </p>
            </div>
          </div>
        </div>
        {/* 📈 GRÁFICO DE BARRAS DISTRIBUÍDO EM TELA CHEIA (DESKTOP COMPLETO) */}
        <div className="p-6 bg-card border rounded-xl shadow-sm space-y-4">
          <div className="flex items-center gap-1.5 border-b border-border pb-2">
            <TrendingUp className="size-4 text-primary" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Volumetria e Densidade do Faturamento no Período
            </h3>
          </div>

          <div className="flex items-end justify-between h-48 pt-6 px-4 bg-muted/20 border border-border/40 rounded-xl shadow-inner overflow-x-auto gap-2 sm:gap-4 md:gap-6">
            {(h.valoresGrafico || []).map((valor: number, idx: number) => {
              const alturaPercentual = Math.min(Math.max((valor / h.maiorValorDia) * 100, 4), 100);

              return (
                <div
                  key={idx}
                  className="flex-1 flex flex-col items-center gap-2 group h-full justify-end relative min-w-[24px]"
                >
                  {/* Tooltip flutuante calibrado para o monitor */}
                  <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute bg-popover border border-border text-[10px] font-mono font-bold py-1 px-2 rounded -translate-y-20 shadow-xl pointer-events-none text-blue-400 z-10 whitespace-nowrap">
                    {formatarReal(valor)}
                  </div>

                  {/* Barra Vertical Esticada */}
                  <div
                    className={`w-full max-w-[45px] rounded-t-md transition-all duration-500 shadow-md ${
                      valor > 0
                        ? "bg-blue-500 group-hover:bg-blue-400 shadow-blue-500/10"
                        : "bg-muted-foreground/10"
                    }`}
                    style={{ height: `${alturaPercentual}%` }}
                  />

                  {/* Legenda inferior adaptável (Horas, Dias ou Meses do Ano) */}
                  <span className="text-[9px] font-mono font-bold text-muted-foreground uppercase pt-1 border-t border-border/30 w-full text-center truncate">
                    {visao === "SEMANAL"
                      ? ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"][idx]
                      : visao === "DIARIO"
                        ? `${idx}h`
                        : visao === "ANUAL"
                          ? [
                              "Jan",
                              "Fev",
                              "Mar",
                              "Abr",
                              "Mai",
                              "Jun",
                              "Jul",
                              "Ago",
                              "Set",
                              "Out",
                              "Nov",
                              "Dez",
                            ][idx]
                          : `P${idx + 1}`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 📋 QUADRO INFERIOR DE VOLUMETRIA E AUDITORIA DE BILHETES */}
        <div className="p-5 bg-card border rounded-xl shadow-sm space-y-4">
          <div className="grid gap-4 sm:grid-cols-3 text-center">
            <div className="bg-muted/30 border border-border/80 rounded-xl p-4 shadow-sm">
              <span className="text-[10px] uppercase font-bold text-muted-foreground block tracking-wider">
                Total de Bilhetes Emitidos
              </span>
              <p className="font-mono text-2xl font-black mt-1 text-foreground">
                {h.totalApostas} pules
              </p>
            </div>
            <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-xl p-4 shadow-sm">
              <span className="text-[10px] uppercase font-bold text-emerald-500 block tracking-wider">
                Apostas Premiadas (Ganhadores)
              </span>
              <p className="font-mono text-2xl font-black mt-1 text-emerald-400">
                {h.totalGanhas} vezes
              </p>
            </div>
            <div className="bg-rose-500/5 border border-rose-500/10 rounded-xl p-4 shadow-sm">
              <span className="text-[10px] uppercase font-bold text-rose-500 block tracking-wider">
                Apostas Não Premiadas (Banca)
              </span>
              <p className="font-mono text-2xl font-black mt-1 text-rose-400">
                {h.totalApostas - h.totalGanhas} pules
              </p>
            </div>
          </div>
        </div>

        {/* 🤖 PAINEL ADICIONADO: AUDITORIA E DESEMPENHO INDIVIDUAL POR MAQUINA (DESKTOP) */}
        <div className="p-5 bg-card border rounded-xl shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <div className="flex items-center gap-1.5">
              <BarChart3 className="size-4 text-primary" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Desempenho e Produtividade por Máquina Ativa
              </h3>
            </div>
            <span className="text-[10px] bg-muted px-2 py-0.5 rounded text-muted-foreground font-mono font-semibold">
              {listaTerminais.length} Terminais Cadastrados
            </span>
          </div>

          {/* GRID RESPONSIVO EXPANDIDO PARA COMPUTADOR */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {listaTerminais.map((term) => (
              <div
                key={term.id}
                className={`p-4 rounded-xl border transition-all duration-200 hover:shadow-md ${
                  term.lucroLiquido >= 0
                    ? "bg-muted/10 border-border/80"
                    : "bg-rose-500/5 border-rose-500/20"
                }`}
              >
                {/* Cabeçalho do Cartão da Máquina */}
                <div className="flex items-start justify-between border-b border-border/40 pb-2 mb-3">
                  <div>
                    <h4 className="font-mono text-sm font-black text-primary tracking-wide">
                      🤖 {term.code}
                    </h4>
                    <p className="text-[11px] text-muted-foreground font-sans mt-0.5">
                      {term.name} ·{" "}
                      <span className="font-mono text-[10px] bg-muted px-1.5 py-0.2 rounded font-semibold text-foreground/80">
                        {term.sdk}
                      </span>
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground block">
                      Volumetria
                    </span>
                    <span className="font-mono text-xs font-bold text-foreground/90">
                      {term.totalVendas} pules
                    </span>
                  </div>
                </div>

                {/* Fluxo Financeiro Individual do Aparelho */}
                <div className="space-y-1.5 text-xs font-mono">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Entradas Brutas:</span>
                    <span className="text-foreground font-bold">
                      {formatarReal(term.faturamento)}
                    </span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Prêmios Pagos:</span>
                    <span className="text-orange-400 font-bold">-{formatarReal(term.premios)}</span>
                  </div>

                  {/* Linha de Lucro Líquido Real Isolado da Máquina */}
                  <div className="flex justify-between pt-1.5 border-t border-border/30 mt-1">
                    <span className="font-sans font-bold text-[11px] text-foreground/80 uppercase">
                      Lucro Líquido:
                    </span>
                    <span
                      className={`font-black text-sm ${
                        term.lucroLiquido >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {formatarReal(term.lucroLiquido)}
                    </span>
                  </div>
                </div>
              </div>
            ))}

            {listaTerminais.length === 0 && (
              <div className="col-span-full py-8 text-center text-xs text-muted-foreground italic font-sans">
                Nenhum terminal físico registrado no banco de dados para auditoria...
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

// Componente de botão encapsulado
function Button({
  children,
  className,
  variant: _variant,
  size: _size,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: string; size?: string }) {
  return (
    <button
      className={`inline-flex items-center justify-center text-xs font-semibold tracking-wide transition-all focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export default FinanceiroHistoricoPage;
