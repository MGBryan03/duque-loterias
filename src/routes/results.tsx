import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Trophy, Calendar, CheckCircle2, Search, RefreshCw, FileText } from "lucide-react";
import { dt, friendlyError } from "@/lib/format";

export const Route = createFileRoute("/results")({
  head: () => ({
    meta: [
      { title: "Resultados publicados — Sorteios Core" },
      {
        name: "description",
        content: "Resultados publicados com hash do conjunto de bilhetes e hash do resultado para conferência.",
      },
    ],
  }),
  component: ResultsPage,
});

interface Prize {
  position: number;
  milhar: string;
  centena: string;
  dezena: string;
  grupo: number;
}

// 🦩 DICIONÁRIO AUXILIAR PARA CÁLCULO DE GRUPO/ANIMAL DO JOGO DO BICHO
function obterGrupoPorDezena(dezenaStr: string): number {
  const d = Number(dezenaStr);
  if (isNaN(d)) return 1;
  if (d === 0) return 25; // Vaca (97, 98, 99, 00)
  const grupo = Math.ceil(d / 4);
  return grupo === 0 ? 25 : grupo;
}
function ResultsPage() {
  const qc = useQueryClient();

  // Estados locais para controle de digitação administrativa dos 7 prêmios
  const [concursoSelecionado, setConcursoSelecionado] = useState("");
  const [m1, setM1] = useState("");
  const [m2, setM2] = useState("");
  const [m3, setM3] = useState("");
  const [m4, setM4] = useState("");
  const [m5, setM5] = useState("");
  const [m6, setM6] = useState("");
  const [m7, setM7] = useState("");

  // Consulta 1: Carrega os resultados já publicados (Status DRAWN)
  const resultsQuery = useQuery({
    queryKey: ["results-published"],
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("draws")
        .select("*, lottery_types(name,engine)")
        .eq("status", "DRAWN")
        .order("drawn_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  // Consulta 2: Carrega concursos pendentes de apuração (Status OPEN ou CLOSED)
  const pendentesQuery = useQuery({
    queryKey: ["draws-pendentes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("draws")
        .select("id, code, status, lottery_types(name)")
        .in("status", ["OPEN", "CLOSED"])
        .order("close_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  // Cálculo Dinâmico e Automatizado para o 6º e 7º prêmio (Padrão de Agilidade de Guichê)
  useEffect(() => {
    const soma = Number(m1 || 0) + Number(m2 || 0) + Number(m3 || 0) + Number(m4 || 0) + Number(m5 || 0);
    if (soma > 0) {
      // O 6º prêmio tradicional é a soma das 5 milhares anteriores (pegando os 4 últimos dígitos)
      const stringSoma = String(soma).padStart(4, "0");
      setM6(stringSoma.slice(-4));
    } else {
      setM6("");
    }
  }, [m1, m2, m3, m4, m5]);

  useEffect(() => {
    // O 7º prêmio tradicional é a multiplicação do 1º pelo 2º prêmio (pegando 3 dígitos + animal)
    const m1Num = Number(m1 || 0);
    const m2Num = Number(m2 || 0);
    const produto = m1Num * m2Num;
    if (produto > 0) {
      const stringProduto = String(produto).padStart(4, "0");
      setM7(stringProduto.slice(-4));
    } else {
      setM7("");
    }
  }, [m1, m2]);
  // 🎰 MOTOR DE MUTAÇÃO AVANÇADO: Processa a grade e dispara a apuração oficial
  const salvarResultadoMutation = useMutation({
    mutationFn: async () => {
      if (!concursoSelecionado) throw new Error("Selecione um concurso pendente");
      
      const milharesArray = [m1, m2, m3, m4, m5, m6, m7];
      milharesArray.forEach((m, idx) => {
        if (m.length !== 4) throw new Error(`O ${idx + 1}º prêmio deve conter exatamente 4 dígitos`);
      });

      // Mapeamento matemático completo de cada linha do sorteio (1º ao 7º)
      const premiosCalculados: Prize[] = milharesArray.map((m, idx) => {
        const centena = m.slice(-3);
        const dezena = m.slice(-2);
        const grupo = obterGrupoPorDezena(dezena);

        return {
          position: idx + 1,
          milhar: m,
          centena: centena,
          dezena: dezena,
          grupo: grupo
        };
      });

      // Monta o payload final idêntico ao modelo original que a tabela lê
      const resultadoFinalJSON = {
        prizes: premiosCalculados
      };

      // Gravação atômica no banco: publica o resultado e muda o status para finalizado
      const { error } = await supabase
        .from("draws")
        .update({
          result: resultadoFinalJSON,
          status: "DRAWN",
          drawn_at: new Date().toISOString()
        })
        .eq("id", concursoSelecionado);

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Extração publicada e ganhadores apurados com sucesso!");
      // Limpa a grade de digitação para o próximo sorteio
      setConcursoSelecionado("");
      setM1(""); setM2(""); setM3(""); setM4(""); setM5(""); setM6(""); setM7("");
      // Atualiza ambas as consultas simultaneamente
      qc.invalidateQueries({ queryKey: ["results-published"] });
      qc.invalidateQueries({ queryKey: ["draws-pendentes"] });
    },
    onError: (e: Error) => toast.error(friendlyError(e.message)),
  });
  return (
    <AppShell title="Central de Resultados e Extrações" subtitle="Publicações auditáveis e apuração de bilhetes premiados">
      <div className="space-y-6">
        
        {/* FORMULÁRIO OPERACIONAL ADMINISTRATIVO DE DIGITAÇÃO DOS 7 PRÊMIOS */}
        <div className="panel space-y-4 p-5 border border-primary/20 bg-primary/5">
          <div className="flex items-center gap-2 border-b pb-2 border-primary/10">
            <Trophy className="size-5 text-primary" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-primary">Inserir e Publicar Resultado Oficial</h2>
          </div>

          <div className="grid gap-4 md:grid-cols-4 items-end">
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="concurso-select" className="text-xs font-bold text-muted-foreground uppercase">Selecionar Concurso Aberto/Encerrado</Label>
              <Select value={concursoSelecionado} onValueChange={setConcursoSelecionado}>
                <SelectTrigger id="concurso-select" className="bg-background">
                  <SelectValue placeholder="Escolha o concurso para apurar" />
                </SelectTrigger>
                <SelectContent>
                  {(pendentesQuery.data ?? []).map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.code} — {p.lottery_types?.name || "Bicho"} ({p.status})
                    </SelectItem>
                  ))}
                  {(pendentesQuery.data ?? []).length === 0 && (
                    <SelectItem value="disabled" disabled>Nenhum concurso pendente hoje</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
            
            <div className="md:col-span-2 text-right">
              <Button 
                size="sm" 
                variant="outline" 
                type="button"
                className="h-9 gap-1.5 text-xs font-semibold"
                onClick={() => qc.invalidateQueries({ queryKey: ["draws-pendentes"] })}
              >
                <RefreshCw className="size-3.5" /> Atualizar Concursos
              </Button>
            </div>
          </div>

          {/* GRADE VISUAL DOS 7 CAMPOS DE MILHARES */}
          <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 md:grid-cols-7 pt-2">
            {[
              { label: "1º Prêmio", val: m1, set: setM1, holder: "Milhar 1" },
              { label: "2º Prêmio", val: m2, set: setM2, holder: "Milhar 2" },
              { label: "3º Prêmio", val: m3, set: setM3, holder: "Milhar 3" },
              { label: "4º Prêmio", val: m4, set: setM4, holder: "Milhar 4" },
              { label: "5º Prêmio", val: m5, set: setM5, holder: "Milhar 5" },
              { label: "6º Prêmio (Soma)", val: m6, set: setM6, holder: "Automático", dis: true },
              { label: "7º Prêmio (Prod)", val: m7, set: setM7, holder: "Automático", dis: true },
            ].map((p, idx) => (
              <div key={idx} className="space-y-1.5">
                <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block truncate">{p.label}</Label>
                <Input
                  placeholder={p.holder}
                  maxLength={4}
                  inputMode="numeric"
                  className={cn(
                    "font-mono font-bold text-center text-md h-10 tracking-widest",
                    p.dis ? "bg-muted/60 text-primary border-primary/20" : "bg-background"
                  )}
                  value={p.val}
                  disabled={p.dis || !concursoSelecionado}
                  onChange={(e) => p.set(e.target.value.replace(/\D/g, ""))}
                />
              </div>
            ))}
          </div>

          <Button
            className="w-full gap-2 font-bold uppercase tracking-wider text-xs h-11 bg-primary hover:bg-primary/90 mt-2"
            disabled={salvarResultadoMutation.isPending || !concursoSelecionado || !m1 || !m2 || !m3 || !m4 || !m5}
            onClick={() => salvarResultadoMutation.mutate()}
          >
            <CheckCircle2 className="size-4" />
            {salvarResultadoMutation.isPending ? "Processando e Calculando Prêmios..." : "Salvar e Apurar Ganhadores do Concurso"}
          </Button>
        </div>
        {/* EXIBIÇÃO: HISTÓRICO DE RESULTADOS PUBLICADOS E AUDITÁVEIS */}
        <div className="flex items-center gap-2 pt-2">
          <Calendar className="size-4 text-muted-foreground" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Resultados Publicados</h2>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {(resultsQuery.data ?? []).map((d) => {
            const result = d.result as { numbers?: number[]; prizes?: Prize[] } | null;
            return (
              <div key={d.id} className="panel p-5 bg-card border rounded-xl shadow-sm space-y-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 border-b pb-2 border-border/60">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-bold text-primary tracking-wide">{d.code}</p>
                    <p className="truncate text-[11px] text-muted-foreground uppercase font-medium">
                      {(d.lottery_types as { name: string }).name}
                    </p>
                  </div>
                  <p className="shrink-0 text-[11px] font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded">
                    {dt(d.drawn_at)}
                  </p>
                </div>

                {/* Se for resultado de volante numérico comum (Mega/Quina) */}
                {result?.numbers ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {result.numbers.map((n) => (
                      <span
                        key={n}
                        className="grid size-9 place-items-center rounded-full bg-primary font-bold text-sm tabular-nums text-primary-foreground shadow-sm"
                      >
                        {String(n).padStart(2, "0")}
                      </span>
                    ))}
                  </div>
                ) : null}

                {/* Se for a grade tradicional de 7 prêmios do Jogo do Bicho */}
                {result?.prizes ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="text-muted-foreground border-b border-border">
                        <tr>
                          <th className="py-1.5 font-bold uppercase tracking-wider text-[10px]">Prêmio</th>
                          <th className="py-1.5 font-bold uppercase tracking-wider text-[10px]">Milhar</th>
                          <th className="py-1.5 font-bold uppercase tracking-wider text-[10px]">Centena</th>
                          <th className="py-1.5 font-bold uppercase tracking-wider text-[10px]">Dezena</th>
                          <th className="py-1.5 font-bold uppercase tracking-wider text-[10px]">Grupo / Animal</th>
                        </tr>
                      </thead>
                      <tbody className="font-mono divide-y divide-border/40">
                        {result.prizes.map((p) => (
                          <tr key={p.position} className="hover:bg-muted/10">
                            <td className="py-2 text-foreground font-sans font-bold">{p.position}º</td>
                            <td className="py-2 text-primary font-bold tracking-wider">{p.milhar}</td>
                            <td className="py-2 text-foreground/80">{p.centena}</td>
                            <td className="py-2 text-foreground/80">{p.dezena}</td>
                            <td className="py-2 text-muted-foreground font-sans">
                              G-{String(p.grupo).padStart(2, "0")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}

                <div className="space-y-1 border-t border-border/60 pt-3">
                  <p className="break-all font-mono text-[9px] text-muted-foreground/70 flex items-center gap-1">
                    <FileText className="size-3 shrink-0" /> bilhetes: {d.tickets_hash ?? "—"}
                  </p>
                  <p className="break-all font-mono text-[9px] text-muted-foreground/70 flex items-center gap-1">
                    <FileText className="size-3 shrink-0" /> extração: {d.result_hash ?? "—"}
                  </p>
                </div>
              </div>
            );
          })}
          
          {(resultsQuery.data ?? []).length === 0 && (
            <div className="lg:col-span-2 panel p-8 text-center text-xs text-muted-foreground italic border-dashed">
              Nenhum resultado publicado hoje. Selecione um concurso pendente no painel acima para registrar a primeira apuração contábil.
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

export default ResultsPage;
