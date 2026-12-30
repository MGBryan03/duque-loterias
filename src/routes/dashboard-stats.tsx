import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { requireStaff } from "@/lib/require-staff";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import {
  BarChart3,
  Calendar,
  DollarSign,
  TrendingUp,
  ArrowDownRight,
  ArrowUpRight,
  Percent,
  RefreshCw,
} from "lucide-react";

export const Route = createFileRoute("/dashboard-stats")({
  beforeLoad: requireStaff,
  head: () => ({
    meta: [
      { title: "Financeiro — Duque Loterias" },
      {
        name: "description",
        content:
          "Painel consolidado de faturamento, prêmios pagos e lucro líquido filtrado por períodos.",
      },
    ],
  }),
  component: DashboardStatsPage,
});

type PeriodoFiltro = "DIARIO" | "SEMANAL" | "MENSAL" | "TRIMESTRAL" | "SEMESTRAL" | "ANUAL";

function formatarMoedaBrl(valor: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(valor);
}

function DashboardStatsPage() {
  const { isStaff } = useAuth();
  const [periodo, setPeriodo] = useState<PeriodoFiltro>("MENSAL");

  const statsQuery = useQuery({
    queryKey: ["banca-estatisticas-financeiras-nacionais", periodo],
    enabled: isStaff,
    refetchInterval: 20000,
    queryFn: async () => {
      const dataInicio = new Date();
      dataInicio.setHours(0, 0, 0, 0);

      if (periodo === "SEMANAL") {
        dataInicio.setDate(dataInicio.getDate() - 7);
      } else if (periodo === "MENSAL") {
        dataInicio.setMonth(dataInicio.getMonth() - 1);
      } else if (periodo === "TRIMESTRAL") {
        dataInicio.setMonth(dataInicio.getMonth() - 3);
      } else if (periodo === "SEMESTRAL") {
        dataInicio.setMonth(dataInicio.getMonth() - 6);
      } else if (periodo === "ANUAL") {
        dataInicio.setFullYear(dataInicio.getFullYear() - 1);
      }

      const isoString = dataInicio.toISOString();

      const { data, error } = await supabase
        .from("tickets")
        .select("amount, prize_won, status")
        .gte("created_at", isoString);

      if (error) throw error;

      let volumeBruto = 0;
      let premiosPagos = 0;
      let bilhetesGanhosContador = 0;
      let bilhetesPerdidosContador = 0;

      (data ?? []).forEach((t) => {
        const valorAposta = Number(t.amount || 0);
        const valorPremio = Number(t.prize_won || 0);

        volumeBruto += valorAposta;
        premiosPagos += valorPremio;

        if (t.status === "GANHOU" || t.status === "PREMIADO" || valorPremio > 0) {
          bilhetesGanhosContador++;
        } else if (t.status === "PERDEU") {
          bilhetesPerdidosContador++;
        }
      });

      const lucroLiquido = volumeBruto - premiosPagos;
      const margemLucro = volumeBruto > 0 ? (lucroLiquido / volumeBruto) * 100 : 0;

      return {
        volumeBruto,
        premiosPagos,
        lucroLiquido,
        margemLucro,
        totalBilhetes: (data ?? []).length,
        bilhetesGanhos: bilhetesGanhosContador,
        bilhetesPerdidos: bilhetesPerdidosContador,
      };
    },
  });

  const res = statsQuery.data || {
    volumeBruto: 0,
    premiosPagos: 0,
    lucroLiquido: 0,
    margemLucro: 0,
    totalBilhetes: 0,
    bilhetesGanhos: 0,
    bilhetesPerdidos: 0,
  };
  return (
    <AppShell
      title="Estatísticas Gerenciais e Balancete"
      subtitle="Acompanhamento contábil unificado com separação de faturamento por períodos"
    >
      <div className="space-y-6">
        {/* 🛠️ BARRA DE FILTROS INTERATIVOS POR PERÍODO */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-muted/40 border border-border/80 rounded-xl">
          <div className="flex items-center gap-2">
            <Calendar className="size-4 text-primary" />
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Período Contábil Analisado
            </span>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-1.5">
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
                variant={periodo === p.id ? "default" : "outline"}
                className={`h-8 text-xs font-bold uppercase tracking-wide px-3 rounded-md border ${
                  periodo === p.id
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "bg-background text-foreground"
                }`}
                onClick={() => setPeriodo(p.id as PeriodoFiltro)}
              >
                {p.label}
              </Button>
            ))}

            <Button
              size="sm"
              variant="ghost"
              className="h-8 w-8 p-0 ml-2 flex items-center justify-center bg-transparent border-0 hover:bg-muted/30"
              onClick={() => statsQuery.refetch()}
            >
              <RefreshCw className={`size-3.5 ${statsQuery.isFetching ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>

        {/* 📊 GRID PRINCIPAL DE INDICADORES FINANCEIROS */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* CARD 1: VOLUME BRUTO / ENTRADA */}
          <div className="p-5 bg-card border rounded-xl space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Volume Bruto (Entrada)
              </span>
              <div className="p-2 bg-blue-500/10 rounded-lg text-blue-400">
                <DollarSign className="size-4" />
              </div>
            </div>
            <div className="space-y-0.5">
              <h3 className="text-2xl font-bold tracking-tight font-mono text-blue-500">
                {formatarMoedaBrl(res.volumeBruto)}
              </h3>
              <p className="text-[11px] text-muted-foreground">Total arrecadado em pules de rua</p>
            </div>
          </div>

          {/* CARD 2: PRÊMIOS PAGOS / SAÍDA */}
          <div className="p-5 bg-card border rounded-xl space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Prêmios Pagos (Saída)
              </span>
              <div className="p-2 bg-orange-500/10 rounded-lg text-orange-400">
                <BarChart3 className="size-4" />
              </div>
            </div>
            <div className="space-y-0.5">
              <h3 className="text-2xl font-bold tracking-tight font-mono text-orange-400">
                {formatarMoedaBrl(res.premiosPagos)}
              </h3>
              <p className="text-[11px] text-muted-foreground">Total liquidado para apostadores</p>
            </div>
          </div>

          {/* CARD 3: LUCRO REAL LÍQUIDO (DINÂMICO) */}
          <div
            className={`p-5 border rounded-xl space-y-2 shadow-sm transition-colors ${
              res.lucroLiquido >= 0
                ? "bg-emerald-500/5 border-emerald-500/20"
                : "bg-rose-500/5 border-rose-500/20"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Lucro Real Líquido
              </span>
              <div
                className={`p-2 rounded-lg ${
                  res.lucroLiquido >= 0
                    ? "bg-emerald-500/10 text-emerald-400"
                    : "bg-rose-500/10 text-rose-400"
                }`}
              >
                {res.lucroLiquido >= 0 ? (
                  <ArrowUpRight className="size-4" />
                ) : (
                  <ArrowDownRight className="size-4" />
                )}
              </div>
            </div>
            <div className="space-y-0.5">
              <h3
                className={`text-2xl font-bold tracking-tight font-mono ${
                  res.lucroLiquido >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {formatarMoedaBrl(res.lucroLiquido)}
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Balanço contábil líquido final do período
              </p>
            </div>
          </div>
          {/* CARD 4: RETENÇÃO / MARGEM DE GGR */}
          <div className="p-5 bg-card border rounded-xl space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Margem de Retenção (GGR)
              </span>
              <div className="p-2 bg-purple-500/10 rounded-lg text-purple-400">
                <Percent className="size-4" />
              </div>
            </div>
            <div className="space-y-0.5">
              <h3 className="text-2xl font-bold tracking-tight font-mono text-purple-400">
                {res.margemLucro.toFixed(2)}%
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Porcentagem líquida retida pela banca
              </p>
            </div>
          </div>
        </div>

        {/* 📈 VOLUMETRIA E AUDITORIA DE BILHETES NO PERÍODO */}
        <div className="p-5 bg-card border rounded-xl space-y-4 shadow-sm">
          <div className="flex items-center gap-1.5 border-b pb-2">
            <TrendingUp className="size-4 text-primary" />
            <h3 className="text-xs font-bold uppercase tracking-wider">
              Métricas de Amostragem de Pules
            </h3>
          </div>

          <div className="grid gap-4 sm:grid-cols-3 text-center">
            <div className="bg-muted/20 border rounded-lg p-3">
              <span className="text-[10px] uppercase font-bold text-muted-foreground">
                Total de Bilhetes Processados
              </span>
              <p className="font-mono text-xl font-bold mt-1 text-foreground">
                {res.totalBilhetes}
              </p>
            </div>
            <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-lg p-3">
              <span className="text-[10px] uppercase font-bold text-emerald-500">
                Pules Premiadas (Ganhadores)
              </span>
              <p className="font-mono text-xl font-bold mt-1 text-emerald-400">
                {res.bilhetesGanhos}
              </p>
            </div>
            <div className="bg-rose-500/5 border border-rose-500/10 rounded-lg p-3">
              <span className="text-[10px] uppercase font-bold text-rose-500">
                Pules Não Premiadas (Perdedores)
              </span>
              <p className="font-mono text-xl font-bold mt-1 text-rose-400">
                {res.bilhetesPerdidos}
              </p>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

// 🛠️ COMPONENTE AUXILIAR INTERNO: Renderiza um botão HTML estilizado de forma 100% autônoma
function Button({
  children,
  className,
  variant: _variant,
  size: _size,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: string; size?: string }) {
  return (
    <button
      className={`inline-flex items-center justify-center text-xs font-medium transition-colors focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 hover:bg-muted/20 active:scale-[0.98] ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export default DashboardStatsPage;
