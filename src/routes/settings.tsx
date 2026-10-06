import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sliders, DollarSign, CheckCircle2, Ban, RefreshCw, ShieldAlert, Settings } from "lucide-react";
import { toast } from "sonner";
import { brl } from "@/lib/format";

export const Route = createFileRoute("/settings")({
  component: SettingsPage,
});

interface RiskLimit {
  id: string;
  modality: string;
  max_amount: number;
  specific_number: string | null;
  is_active: boolean;
}

function SettingsPage() {
  const qc = useQueryClient();
  
  const [modalidade, setModalidade] = useState("MILHAR");
  const [limiteValor, setLimiteValor] = useState("");
  const [numeroEspecifico, setNumeroEspecifico] = useState("");

  const limitsQuery = useQuery({
    queryKey: ["banca-settings-risk-limits-v3"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("banca_risk_limits")
        .select("*");
      if (error) return [];
      return (data as RiskLimit[]) ?? [];
    },
  });

  const saveLimitMutation = useMutation({
    mutationFn: async () => {
      if (!limiteValor) throw new Error("Informe o valor do limite máximo");
      const { error } = await (supabase as any)
        .from("banca_risk_limits")
        .insert({
          modality: modalidade.toUpperCase(),
          max_amount: Number(limiteValor),
          specific_number: numeroEspecifico.trim() || null,
          is_active: true
        });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Trava de risco para Lambada/Modalidades publicada com sucesso!");
      setLimiteValor("");
      setNumeroEspecifico("");
      qc.invalidateQueries({ queryKey: ["banca-settings-risk-limits-v3"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <AppShell
      title="Configurações e Controle de Risco"
      subtitle="Gerencie os parâmetros globais da plataforma e estipule os tetos máximos para blindar o caixa contra estouros da Lambada."
    >
      <div className="space-y-6">
        {/* BLOCO DE TRAVAS DE RISCO INTEGRADO */}
        <div className="grid gap-4 lg:grid-cols-[1fr_22rem] items-start">
          
          <div className="space-y-4">
            <div className="panel p-5 border border-rose-500/20 bg-rose-500/5 rounded-xl space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-rose-500 flex items-center gap-1.5">
                <Sliders className="size-4" /> Configurar Teto Financeiro Diário
              </h3>

              <div className="grid gap-4 sm:grid-cols-3 items-end">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground font-semibold">Tipo de Modalidade</Label>
                  <select 
                    value={modalidade} 
                    onChange={(e) => setModalidade(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors font-medium text-foreground"
                  >
                    <option value="MILHAR">Milhar (3000x)</option>
                    <option value="CENTENA">Centena (500x)</option>
                    <option value="DEZENA">Dezena (50x)</option>
                    <option value="GRUPO">Grupo (15x)</option>
                    <option value="LAMBADA_RP">💥 Lambada - Repetiu Perdeu (RP)</option>
                    <option value="LAMBADA_CR">🎰 Lambada - Com Repetição (CR)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground font-semibold">Valor Teto Limite (R\$)</Label>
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
                  <Label className="text-xs text-muted-foreground font-semibold">Nº Grupos / Filtro (Opcional)</Label>
                  <Input
                    placeholder="Ex: 12 (Vazio para Todos)"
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

            <div className="flex items-center justify-between pt-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Ban className="size-4" /> Regras de Travamento Ativas no Servidor de Rua
              </h3>
              <Button size="sm" variant="ghost" className="h-7 text-xs gap-1" onClick={() => qc.invalidateQueries({ queryKey: ["banca-settings-risk-limits-v3"] })}>
                <RefreshCw className="size-3" /> Atualizar Regras
              </Button>
            </div>

            <div className="bg-card border rounded-xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted/40 text-muted-foreground uppercase tracking-wider border-b border-border">
                    <tr>
                      <th className="p-3">Modalidade</th>
                      <th className="p-3">Filtro / Grupos</th>
                      <th className="p-3">Teto Diário Máximo</th>
                      <th className="p-3 text-right">Status da Trava</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60 font-mono">
                    {(limitsQuery.data ?? []).map((limit) => (
                      <tr key={limit.id} className="hover:bg-muted/30">
                        <td className="p-3 font-sans font-bold text-foreground">{limit.modality?.replace("_", " ")}</td>
                        <td className="p-3 text-rose-500 font-bold">
                          {limit.specific_number ? `${limit.specific_number} GRUPOS` : "✨ TODA A GRADE"}
                        </td>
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
                          Nenhum teto de risco configurado para a Lambada. Volumes de aposta ilimitados.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <ShieldAlert className="size-4" /> Como funciona a trava de risco?
            </h3>
            
            <div className="panel p-5 bg-card border border-border rounded-xl space-y-3.5 text-xs text-muted-foreground leading-relaxed">
              <p>
                O motor contábil realiza uma checagem contínua em cada clique do operador no **PDV** ou envio pela **Maquininha Gertec** [y0B7tq, EgT-k0].
              </p>
              <div className="bg-muted/50 p-3 rounded-lg border font-medium space-y-2 text-foreground font-sans">
                <p className="text-[10px] uppercase font-bold text-rose-500 tracking-wider">Validação da Lambada:</p>
                <p>1. O operador escolhe vender uma Lambada (Ex: 12 Grupos).</p>
                <p>2. O sistema soma o total de apostas já feitas nessa faixa hoje.</p>
                <p>3. Se a soma estourar o **Teto Máximo**, o bilhete é rejeitado antes de imprimir!</p>
              </div>
            </div>
          </div>

        </div>

        {/* ÁREA COORDENADA DE CONFIGURAÇÕES PADRÃO DO SISTEMA */}
        <div className="panel p-5 space-y-4 border">
          <div className="flex items-center gap-2 border-b pb-2">
            <Settings className="size-4 text-muted-foreground" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Parâmetros Gerais do Sistema</h3>
          </div>
          <p className="text-xs text-muted-foreground italic">
            Servidores centrais operando em conformidade com cotações dinâmicas de Lambada e tabelas oficiais.
          </p>
        </div>
      </div>
    </AppShell>
  );
}

export default SettingsPage;
