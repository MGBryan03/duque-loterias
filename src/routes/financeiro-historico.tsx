import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { ChevronLeft, ChevronRight, BarChart3, Calendar, CheckCircle2, XCircle, TrendingUp } from "lucide-react";

export const Route = createFileRoute("/financeiro-historico")({
  head: () => ({
    meta: [
      { title: "Histórico de Ganhos Acumulados — Sorteios Core" },
      { name: "description", content: "Gráficos de desempenho e faturamento contábil semanal e mensal no estilo Uber." },
    ],
  }),
  component: FinanceiroHistoricoPage,
});

function formatarReal(valor: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);
}

function FinanceiroHistoricoPage() {
  // Controle de Abas: SEMANAS ou MESES igual ao app da Uber
  const [visao, setVisao] = useState<"SEMANAL" | "MENSAL">("SEMANAL");
  // Índice de navegação para frente e para trás (< e >)
  const [deslocamento, setDeslocamento] = useState<number>(0);

  // 🕒 Engenharia de Calendário: Calcula o intervalo exato da semana selecionada
  const datasIntervalo = useMemo(() => {
    const hoje = new Date();
    
    if (visao === "SEMANAL") {
      // Encontra a segunda-feira da semana atual e aplica o deslocamento de semanas (< >)
      const diaAtual = hoje.getDay();
      const distanciaSegunda = diaAtual === 0 ? -6 : 1 - diaAtual;
      
      const segundaFeira = new Date(hoje);
      segundaFeira.setDate(hoje.getDate() + distanciaSegunda + (deslocamento * 7));
      segundaFeira.setHours(0, 0, 0, 0);

      const domingo = new Date(segundaFeira);
      domingo.setDate(segundaFeira.getDate() + 6);
      domingo.setHours(23, 59, 59, 999);

      return { inicio: segundaFeira, fim: domingo };
    } else {
      // Visão Mensal com deslocamento de meses
      const primeiroDoMes = new Date(hoje.getFullYear(), hoje.getMonth() + deslocamento, 1, 0, 0, 0, 0);
      const ultimoDoMes = new Date(hoje.getFullYear(), hoje.getMonth() + deslocamento + 1, 0, 23, 59, 59, 999);
      return { inicio: primeiroDoMes, fim: ultimoDoMes };
    }
  }, [visao, deslocamento]);

  // Texto formatado para o cabeçalho de navegação (Ex: 28 de set. - 5 de out.)
  const textoCabecalhoPeriodo = useMemo(() => {
    const opcoes: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
    if (visao === "SEMANAL") {
      return `${datasIntervalo.inicio.toLocaleDateString("pt-BR", opcoes)} - ${datasIntervalo.fim.toLocaleDateString("pt-BR", opcoes)}`;
    }
    return datasIntervalo.inicio.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }).toUpperCase();
  }, [datasIntervalo, visao]);

  // CONSULTA: Puxa os bilhetes limitados ao intervalo da página ativa
  const historicoQuery = useQuery({
    queryKey: ["banca-historico-uber", visao, deslocamento],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tickets")
        .select("amount, prize_won, status, created_at")
        .gte("created_at", datasIntervalo.inicio.toISOString())
        .lte("created_at", datasIntervalo.fim.toISOString());

      if (error) throw error;

      // Inicia a grade de dias da semana (Segunda a Domingo) zerada para o gráfico
      const diasValores = Array(7).fill(0);
      let faturamentoTotal = 0;
      let saídasPremios = 0;
      let totalApostas = 0;
      let totalGanhas = 0;

      (data ?? []).forEach((t: any) => {
        const valor = Number(t.amount || 0);
        const premio = Number(t.prize_won || 0);
        faturamentoTotal += valor;
        saídasPremios += premio;
        totalApostas++;

        if (t.status === "GANHOU" || t.status === "PREMIADO" || premio > 0) {
          totalGanhas++;
        }

        // Distribui o valor no dia da semana correspondente (0 = Segunda, ..., 6 = Domingo)
        const dataAposta = new Date(t.created_at);
        let diaSemanaIndex = dataAposta.getDay() - 1; // Ajusta para segunda ser 0
        if (diaSemanaIndex === -1) diaSemanaIndex = 6; // Domingo vira index 6
        
        if (diaSemanaIndex >= 0 && diaSemanaIndex < 7) {
          diasValores[diaSemanaIndex] += valor;
        }
      });

      // Encontra qual foi o dia de maior movimento para esticar a barra do gráfico proporcionalmente
      const maiorValorDia = Math.max(...diasValores, 1);

      return {
        diasValores,
        maiorValorDia,
        faturamentoTotal,
        saídasPremios,
        lucroLiquido: faturamentoTotal - saídasPremios,
        totalApostas,
        totalGanhas
      };
    },
  });

  const h = historicoQuery.data || {
    diasValores: Array(7).fill(0),
    maiorValorDia: 1,
    faturamentoTotal: 0,
    saídasPremios: 0,
    lucroLiquido: 0,
    totalApostas: 0,
    totalGanhas: 0
  };
  const diasDaSemanaNome = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

  return (
    <AppShell 
      title="Histórico de Ganhos" 
      subtitle="Acompanhamento consolidado de desempenho contábil em formato de volumetria periódica"
    >
      <div className="max-w-md mx-auto space-y-6 bg-[#09090b] text-white p-4 rounded-2xl border border-neutral-800 shadow-2xl">
        
        {/* 📑 SELETOR DE MODALIDADE: SEMANAS OU MESES */}
        <div className="flex bg-neutral-900 p-1 rounded-xl border border-neutral-800">
          <button
            type="button"
            className={`flex-1 py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
              visao === "SEMANAL" ? "bg-neutral-800 text-white shadow-md" : "text-neutral-400 hover:text-white"
            }`}
            onClick={() => { setVisao("SEMANAL"); setDeslocamento(0); }}
          >
            Semanas
          </button>
          <button
            type="button"
            className={`flex-1 py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
              visao === "MENSAL" ? "bg-neutral-800 text-white shadow-md" : "text-neutral-400 hover:text-white"
            }`}
            onClick={() => { setVisao("MENSAL"); setDeslocamento(0); }}
          >
            Meses
          </button>
        </div>

        {/* 🎛️ NAVEGADOR DE PÁGINAS COM SETAS (< E >) ESTILO UBER */}
        <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
          <button
            type="button"
            className="p-2 bg-neutral-900 border border-neutral-800 rounded-xl hover:bg-neutral-800 active:scale-95 transition-all text-neutral-300"
            onClick={() => setDeslocamento(prev => prev - 1)}
          >
            <ChevronLeft className="size-5" />
          </button>
          
          <div className="text-center space-y-0.5">
            <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Período Selecionado</span>
            <h2 className="text-sm font-black tracking-wide text-neutral-100 font-sans">{textoCabecalhoPeriodo}</h2>
          </div>

          <button
            type="button"
            className={`p-2 bg-neutral-900 border border-neutral-800 rounded-xl hover:bg-neutral-800 active:scale-95 transition-all text-neutral-300 ${
              deslocamento >= 0 ? "opacity-30 pointer-events-none" : ""
            }`}
            onClick={() => setDeslocamento(prev => prev + 1)}
          >
            <ChevronRight className="size-5" />
          </button>
        </div>

        {/* 📊 CENTRO PRINCIPAL: EXIBIÇÃO EM DINHEIRO GRANDE */}
        <div className="text-center space-y-1 py-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">Ganhos Totais Líquidos</p>
          <h1 className="text-4xl font-black font-mono tracking-tight text-emerald-400">
            {formatarReal(h.lucroLiquido)}
          </h1>
          <p className="text-[10px] text-neutral-500 font-sans">Já deduzidos todos os prêmios pagos da banca</p>
        </div>

        {/* 📈 GRÁFICO DE BARRAS VERTICAIS PROPORCIONAIS (ESTILO CORRIDA UBER) */}
        {visao === "SEMANAL" ? (
          <div className="bg-neutral-900/50 border border-neutral-800/60 rounded-xl p-4 space-y-4 shadow-inner">
            <div className="flex items-end justify-between h-32 pt-2 px-1 gap-2">
              {h.diasValores.map((valor, idx) => {
                // Calcula a altura percentual de cada barra baseada no maior dia de movimento
                const alturaPercentual = Math.min(Math.max((valor / h.maiorValorDia) * 100, 4), 100);
                
                return (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-2 group h-full justify-end">
                    {/* Balão flutuante ao passar o mouse com o valor do dia */}
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute bg-black border border-neutral-700 text-[9px] font-mono font-bold py-1 px-1.5 rounded -translate-y-12 shadow-xl pointer-events-none text-emerald-400 z-10">
                      {formatarReal(valor)}
                    </div>
                    
                    {/* A barra vertical esmeralda/azul */}
                    <div 
                      className={`w-full rounded-t-md transition-all duration-500 shadow-md ${
                        valor > 0 ? "bg-blue-500 group-hover:bg-blue-400" : "bg-neutral-800"
                      }`}
                      style={{ height: `${alturaPercentual}%` }}
                    />
                  </div>
                );
              })}
            </div>
            
            {/* Linha dos nomes dos dias (Seg, Ter, Qua...) */}
            <div className="flex justify-between border-t border-neutral-800 pt-2 px-1">
              {diasDaSemanaNome.map((nome, idx) => (
                <span key={idx} className="flex-1 text-center font-sans font-bold text-[10px] text-neutral-400">
                  {nome}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        {/* 📋 DETALHAMENTO DE CAIXA E CONTABILIDADE EM CARTÕES */}
        <div className="space-y-3 pt-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400 pl-1">Detalhamento Financeiro</h3>
          
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 space-y-3 divide-y divide-neutral-800/60">
            
            <div className="flex items-center justify-between text-sm pb-3">
              <span className="text-neutral-400 font-medium">Preço bruto (Entradas)</span>
              <span className="font-mono font-bold text-neutral-200">{formatarReal(h.faturamentoTotal)}</span>
            </div>

            <div className="flex items-center justify-between text-sm pt-3 pb-3">
              <span className="text-neutral-400 font-medium">Preço pago em prêmios</span>
              <span className="font-mono font-bold text-orange-400">-{formatarReal(h.saídasPremios)}</span>
            </div>

            <div className="flex items-center justify-between text-sm pt-3">
              <span className="text-neutral-100 font-bold uppercase tracking-wide">Ganhos líquidos finais</span>
              <span className="font-mono font-black text-base text-emerald-400">{formatarReal(h.lucroLiquido)}</span>
            </div>

          </div>
        </div>

        {/* 🏆 QUADRO DE METRICAS OPERACIONAIS DE AUDITORIA */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <div className="bg-neutral-900/60 border border-neutral-800/80 rounded-xl p-3 flex items-center gap-3">
            <div className="p-2 bg-neutral-800 rounded-lg text-neutral-400">
              <CheckCircle2 className="size-4" />
            </div>
            <div>
              <span className="text-[9px] uppercase font-bold text-neutral-500 block">Total Apostas</span>
              <span className="font-mono text-sm font-bold text-neutral-200">{h.totalApostas} pules</span>
            </div>
          </div>

          <div className="bg-neutral-900/60 border border-neutral-800/80 rounded-xl p-3 flex items-center gap-3">
            <div className="p-2 bg-emerald-500/10 rounded-lg text-emerald-400">
              <TrendingUp className="size-4" />
            </div>
            <div>
              <span className="text-[9px] uppercase font-bold text-neutral-500 block">Premiadas</span>
              <span className="font-mono text-sm font-bold text-emerald-400">{h.totalGanhas} vezes</span>
            </div>
          </div>
        </div>

      </div>
    </AppShell>
  );
}

export default FinanceiroHistoricoPage;