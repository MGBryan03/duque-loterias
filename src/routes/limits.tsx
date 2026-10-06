import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShieldAlert, Ban, CheckCircle2, RefreshCw, Settings2, Sliders, DollarSign } from "lucide-react";
import { toast } from "sonner";
import { brl } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/limits" as any)({
  head: () => ({
    meta: [
      { title: "Gerenciamento de Risco e Travas — Sorteios Core" },
      { name: "description", content: "Painel administrativo de controle de teto de risco financeiro por número estourado." },
    ],
  }),
  component: RiskLimitsPage,
});

function RiskLimitsPage() {
  const qc = useQueryClient();
  
  // Estados para configuração rápida do teto financeiro
  const [modalidade, setModalidade] = useState("MILHAR");
  const [limiteValor, setLimiteValor] = useState("");
  const [numeroEspecifico, setNumeroEspecifico] = useState("");

  // CONSULTA: Puxa da nuvem as regras de travas ativas no momento
  const limitsQuery = useQuery({
    queryKey: ["banca-risk-limits"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("banca_risk_limits" as any)
        .select("*")
        .order("created_at", { ascending: false });
      if (error) return []; // Fallback seguro caso a tabela física ainda esteja subindo
      return data ?? [];
    },
  });
  // MOTOR DE INSERÇÃO: Grava a trava de segurança direto no Supabase
  const saveLimitMutation = useMutation({
    mutationFn: async () => {
      if (!limiteValor) throw new Error("Informe o valor do limite máximo");

      // payload estruturado para a tabela de risco
      const { error } = await supabase
        .from("banca_risk_limits" as any)
        .insert({
          modality: modalidade.toUpperCase(),
          max_amount: Number(limiteValor),
          specific_number: numeroEspecifico.trim() || null,
          is_active: true
        });

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Trava de risco financeiro ativada e publicada na rua!");
      setLimiteValor("");
      setNumeroEspecifico("");
      qc.invalidateQueries({ queryKey: ["banca-risk-limits"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <AppShell
      title="Controle de Risco e Travas de Estouro"
      subtitle="Estipule o teto máximo de dinheiro aceito por palpite para blindar o caixa contra prêmios acumulados perigosos."
    >
      <div className="space-y-6">
        <div className="grid gap-4 lg:grid-cols-[1fr_22rem] items-start">
          
          <div className="space-y-4">
            {/* PAINEL OPERACIONAL: FORMULÁRIO DE CONFIGURAÇÃO DE TETOS */}
            <div className="panel p-5 border border-rose-500/20 bg-rose-500/5 rounded-xl space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-rose-500 flex items-center gap-1.5">
                <Sliders className="size-4" /> Configurar Novo Teto Financeiro Diário
              </h3>

              <div className="grid gap-4 sm:grid-cols-3 items-end">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground font-semibold">Tipo de Modalidade</Label>
                  <select 
                    value={modalidade} 
                    onChange={(e) => setModalidade(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors font-medium"
                  >
                    <option value="MILHAR">Milhar (3000x)</option>
                    <option value="CENTENA">Centena (500x)</option>
                    <option value="DEZENA">Dezena (50x)</option>
                    <option value="GRUPO">Grupo (15x)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground font-semibold">Valor Teto Limite (R$)</Label>
                  <div className="relative">
                    <DollarSign className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
                    <Input
                      type="number"
                      placeholder="Ex: 100.00"
                      className="h-9 pl-8 text-xs font-mono font-bold bg-background"
                      value={limiteValor}
                      onChange={(e) => setLimiteValor(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground font-semibold">Número Específico (Opcional)</Label>
                  <Input
                    placeholder="Deixe vazio para Todos"
                    className="h-9 text-xs font-mono font-bold uppercase bg-background"
                    maxLength={4}
                    value={numeroEspecifico}
                    onChange={(e) => setNumeroEspecifico(e.target.value.replace(/\D/g, ""))}
                  />
                </div>
              </div>

              <Button
                className="w-full font-bold uppercase tracking-wider text-xs h-10 bg-rose-600 hover:bg-rose-700 text-white gap-2"
                disabled={saveLimitMutation.isPending}
                onClick={() => saveLimitMutation.mutate()}
              >
                <CheckCircle2 className="size-4" />
                {saveLimitMutation.isPending ? "Publicando Trava..." : "Ativar Bloqueio de Estouro no PDV"}
              </Button>
            </div>

            {/* TABELA DE TRAVAS QUE ESTÃO ATIVAS NO MOMENTO */}
            <div className="flex items-center justify-between pt-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Ban className="size-4" /> Regras de Travamento Ativas no Servidor de Rua
              </h3>
              <Button size="sm" variant="ghost" className="h-7 text-xs gap-1" onClick={() => qc.invalidateQueries({ queryKey: ["banca-risk-limits"] })}>
                <RefreshCw className="size-3" /> Atualizar Regras
              </Button>
            </div>

            <div className="bg-card border rounded-xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted/40 text-muted-foreground uppercase tracking-wider border-b border-border">
                    <tr>
                      <th className="p-3">Modalidade</th>
                      <th className="p-3">Número Filtrado</th>
                      <th className="p-3">Teto Diário Máximo</th>
                      <th className="p-3 text-right">Status da Trava</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60 font-mono">
                    {(limitsQuery.data ?? []).map((limit: any) => (
                      <tr key={limit.id} className="hover:bg-muted/30">
                        <td className="p-3 font-sans font-bold text-foreground">{limit.modality}</td>
                        <td className="p-3 text-rose-500 font-bold">{limit.specific_number || "✨ TODOS OS NÚMEROS"}</td>
                        <td className="p-3 font-sans font-extrabold text-foreground">{brl(limit.max_amount)}</td>
                        <td className="p-3 text-right">
                          <span className="bg-rose-500/10 text-rose-500 border border-rose-500/20 px-2 py-0.5 rounded text-[10px] font-bold font-sans">
                            BLOQUEANDO ESTOURO
                          </span>
                        </td>
                      </tr>
                    ))}
                    {(limitsQuery.data ?? []).length === 0 && (
                      <tr>
                        <td colSpan={4} className="p-6 text-center text-xs text-muted-foreground italic">
                          Nenhum teto de risco configurado. A banca está aceitando volumes ilimitados de apostas por número.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* COLUNA LATERAL DIREITA: QUADRO DE CRITÉRIOS DE RISCO */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <ShieldAlert className="size-4" /> Como funciona a trava de rua?
            </h3>
            
            <div className="panel p-5 bg-card border border-border rounded-xl space-y-3.5 text-xs text-muted-foreground leading-relaxed">
              <p>
                O motor contábil da plataforma realiza uma checagem contínua em cada clique do operador no **PDV** ou envio pela **Maquininha Gertec** [y0B7tq, EgT-k0].
              </p>
              <div className="bg-muted/50 p-3 rounded-lg border font-medium space-y-2 text-foreground font-sans">
                <p className="text-[10px] uppercase font-bold text-rose-500 tracking-wider">Regra de Validação Contábil:</p>
                <p>1. O cliente escolhe apostar na Milhar <span className="font-mono bg-background px-1 py-0.5 rounded border">1234</span>.</p>
                <p>2. O sistema soma todas as apostas já feitas nessa milhar hoje na rua.</p>
                <p>3. Se a soma das apostas + o valor atual passar do seu **Teto Configurado**, a transação é negada na mesma hora!</p>
              </div>
              <p className="text-[11px] font-medium text-foreground/80">
                Isso impede que uma milhar muito jogada (como datas ou números de pirâmides) quebre o caixa da sua banca caso ela seja sorteada no dia!
              </p>
            </div>
          </div>

        </div>
      </div>
    </AppShell>
  );
}

export default RiskLimitsPage;
