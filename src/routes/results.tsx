import { createFileRoute } from "@tanstack/react-router";
import { requireStaff } from "@/lib/require-staff";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Trophy, Calendar, CheckCircle2, RefreshCw, FileText, Printer } from "lucide-react";
import { dt, friendlyError } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { ShieldAlert } from "lucide-react";

export const Route = createFileRoute("/results")({
  beforeLoad: requireStaff,
  head: () => ({
    meta: [
      { title: "Resultados publicados — Duque Loterias" },
      {
        name: "description",
        content:
          "Resultados publicados com hash do conjunto de bilhetes e hash do resultado para conferência.",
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

const ANIMAIS_BICHO: Record<number, { nome: string; emoji: string }> = {
  1: { nome: "Avestruz", emoji: "🦩" },
  2: { nome: "Águia", emoji: "🦅" },
  3: { nome: "Burro", emoji: "🦏" },
  4: { nome: "Borboleta", emoji: "🦋" },
  5: { nome: "Cachorro", emoji: "🐶" },
  6: { nome: "Cabra", emoji: "🐐" },
  7: { nome: "Carneiro", emoji: "🐑" },
  8: { nome: "Camelo", emoji: "🐪" },
  9: { nome: "Cobra", emoji: "🐍" },
  10: { nome: "Coelho", emoji: "🐰" },
  11: { nome: "Cavalo", emoji: "🐴" },
  12: { nome: "Elefante", emoji: "🐘" },
  13: { nome: "Galo", emoji: "🐓" },
  14: { nome: "Gato", emoji: "🐱" },
  15: { nome: "Jacaré", emoji: "🐊" },
  16: { nome: "Leão", emoji: "🦁" },
  17: { nome: "Macaco", emoji: "🐒" },
  18: { nome: "Porco", emoji: "🐷" },
  19: { nome: "Pavão", emoji: "🦚" },
  20: { nome: "Peru", emoji: "🦃" },
  21: { nome: "Touro", emoji: "🐂" },
  22: { nome: "Tigre", emoji: "🐯" },
  23: { nome: "Urso", emoji: "🐻" },
  24: { nome: "Veado", emoji: "🦌" },
  25: { nome: "Vaca", emoji: "🐄" },
};

const ANIMAIS_BOBINA_LIMPO: Record<number, string> = {
  1: "Avestruz",
  2: "Aguia",
  3: "Burro",
  4: "Borboleta",
  5: "Cachorro",
  6: "Cabra",
  7: "Carneiro",
  8: "Camelo",
  9: "Cobra",
  10: "Coelho",
  11: "Cavalo",
  12: "Elefante",
  13: "Galo",
  14: "Gato",
  15: "Jacare",
  16: "Leao",
  17: "Macaco",
  18: "Porco",
  19: "Pavao",
  20: "Peru",
  21: "Touro",
  22: "Tigre",
  23: "Urso",
  24: "Veado",
  25: "Vaca",
};

function obterGrupoPorDezena(dezenaStr: string): number {
  const d = Number(dezenaStr);
  if (isNaN(d)) return 1;
  if (d === 0) return 25;
  const grupo = Math.ceil(d / 4);
  return grupo === 0 ? 25 : grupo;
}

// FORMATADOR INDESTRUTÍVEL: Cospe as linhas da bobina baseadas no seu modelo físico de papel
function emitirLayoutImpressaoBobina(codigoConcurso: string, listaPremios: Prize[]): string {
  const linhas: string[] = [];
  linhas.push("      < DUQUE ***** >      ");
  linhas.push("    VOCE PODE CONFIAR!    ");
  linhas.push("--------------------------");
  linhas.push("        RESULTADO         ");
  linhas.push(`    Seg, ${new Date().toLocaleDateString("pt-BR")}    `);
  linhas.push("--------------------------");

  const nomeHorario = codigoConcurso.toUpperCase();
  const espacos = Math.max(0, Math.floor((26 - nomeHorario.length) / 2));
  linhas.push(" ".repeat(espacos) + nomeHorario);
  linhas.push("--------------------------");

  const ordenados = [...listaPremios].sort((a, b) => a.position - b.position);

  ordenados.forEach((p) => {
    const prefixo = `${p.position}. `;
    if (p.position <= 5) {
      const bichoNome = ANIMAIS_BOBINA_LIMPO[p.grupo] || "Inexistente";
      linhas.push(`${prefixo}${p.milhar.padStart(4, "0")}  ${p.grupo} ${bichoNome}`);
    } else {
      linhas.push(`${prefixo}${p.milhar.padStart(4, "0")}`);
    }
  });

  linhas.push("--------------------------");
  linhas.push(`IMPRESSO EM: ${new Date().toLocaleString("pt-BR")}`);
  linhas.push("\n\n\n");
  return linhas.join("\n");
}
function ResultsPage() {
  const qc = useQueryClient();
  const { isAdmin, isStaff } = useAuth();

  const [concursoSelecionado, setConcursoSelecionado] = useState("");
  const [m1, setM1] = useState("");
  const [m2, setM2] = useState("");
  const [m3, setM3] = useState("");
  const [m4, setM4] = useState("");
  const [m5, setM5] = useState("");
  const [m6, setM6] = useState("");
  const [m7, setM7] = useState("");

  const resultsQuery = useQuery({
    queryKey: ["results-published"],
    enabled: isStaff,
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

  const pendentesQuery = useQuery({
    queryKey: ["draws-pendentes-adm-manual"],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("draws")
        .select("id, code, status, lottery_types(name)")
        .in("status", ["OPEN", "CLOSED", "CREATED"])
        .order("close_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    const soma =
      Number(m1 || 0) + Number(m2 || 0) + Number(m3 || 0) + Number(m4 || 0) + Number(m5 || 0);
    if (soma > 0) {
      const stringSoma = String(soma).padStart(4, "0");
      setM6(stringSoma.slice(-4));
    } else {
      setM6("");
    }
  }, [m1, m2, m3, m4, m5]);

  // MUTAÇÃO REVISADA: Utiliza a RPC dedicada que persiste o resultado ignorando travas de acúmulo
  const salvarResultadoMutation = useMutation({
    mutationFn: async () => {
      if (!isAdmin) throw new Error("Somente ADMIN ou SUPER_ADMIN podem publicar resultados");
      if (!concursoSelecionado) throw new Error("Selecione um concurso pendente");

      // 🎨 CORREÇÃO CIRÚRGICA: Permite que o 7º prêmio seja salvo com 3 dígitos (padrão tradicional de rua)
      const milharesArray = [m1, m2, m3, m4, m5, m6, m7];
      milharesArray.forEach((m, idx) => {
        const posicaoNaGrade = idx + 1;
        if (posicaoNaGrade === 7) {
          if (m.length !== 3) throw new Error(`O 7º prêmio deve conter exatamente 3 dígitos`);
        } else {
          if (m.length !== 4)
            throw new Error(`O ${posicaoNaGrade}º prêmio deve conter exatamente 4 dígitos`);
        }
      });

      const premiosCalculados: Prize[] = milharesArray.map((m, idx) => {
        const centena = m.slice(-3);
        const dezena = m.slice(-2);
        const grupo = obterGrupoPorDezena(dezena);

        return {
          position: idx + 1,
          milhar: m,
          centena: centena,
          dezena: dezena,
          grupo: grupo,
        };
      });

      const resultadoFinalJSON = {
        prizes: premiosCalculados,
      };

      // Força a inserção através da procedure bypass
      const { error } = await supabase.rpc("force_save_result", {
        _draw_id: concursoSelecionado,
        _result: resultadoFinalJSON,
      });

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Extração publicada e ganhadores apurados com sucesso!");
      setConcursoSelecionado("");
      setM1("");
      setM2("");
      setM3("");
      setM4("");
      setM5("");
      setM6("");
      setM7("");
      qc.invalidateQueries({ queryKey: ["results-published"] });
      qc.invalidateQueries({ queryKey: ["draws-pendentes"] });
    },
    onError: (e: Error) => toast.error(friendlyError(e.message)),
  });
  return (
    <AppShell
      title="Central de Resultados e Extrações"
      subtitle="Publicações auditáveis e apuração de bilhetes premiados"
    >
      <div className="space-y-6">
        {!isAdmin ? (
          <div className="panel flex items-start gap-3 p-5">
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
            <div>
              <p className="text-sm font-medium">Publicação restrita</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Somente ADMIN ou SUPER_ADMIN podem inserir e publicar resultados. Você pode
                consultar os resultados já publicados abaixo.
              </p>
            </div>
          </div>
        ) : (
          <div className="panel space-y-4 p-5 border border-primary/20 bg-primary/5 rounded-xl">
            <div className="flex items-center gap-2 border-b pb-2 border-primary/10">
              <Trophy className="size-5 text-primary" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-primary">
                Inserir e Publicar Resultado Oficial
              </h2>
            </div>

            <div className="grid gap-4 md:grid-cols-4 items-end">
              <div className="space-y-1.5 md:col-span-2">
                <Label
                  htmlFor="concurso-select"
                  className="text-xs font-bold text-muted-foreground uppercase"
                >
                  Selecionar Concurso Aberto/Encerrado
                </Label>
                <Select value={concursoSelecionado} onValueChange={setConcursoSelecionado}>
                  <SelectTrigger id="concurso-select" className="bg-background">
                    <SelectValue placeholder="Escolha o concurso para apurar" />
                  </SelectTrigger>
                  <SelectContent>
                    {(pendentesQuery.data ?? []).map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.code} —{" "}
                        {(Array.isArray(p.lottery_types)
                          ? p.lottery_types[0]?.name
                          : (p.lottery_types as { name?: string } | null)?.name) ||
                          "Modalidade"}{" "}
                        ({p.status})
                      </SelectItem>
                    ))}
                    {(pendentesQuery.data ?? []).length === 0 && (
                      <SelectItem value="disabled" disabled>
                        Nenhum concurso pendente hoje
                      </SelectItem>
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

            <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 md:grid-cols-7 pt-2">
              {[
                { label: "1º Prêmio", val: m1, set: setM1, holder: "Milhar 1" },
                { label: "2º Prêmio", val: m2, set: setM2, holder: "Milhar 2" },
                { label: "3º Prêmio", val: m3, set: setM3, holder: "Milhar 3" },
                { label: "4º Prêmio", val: m4, set: setM4, holder: "Milhar 4" },
                { label: "5º Prêmio", val: m5, set: setM5, holder: "Milhar 5" },
                { label: "6º Prêmio (Soma)", val: m6, set: setM6, holder: "Automático", dis: true },
                { label: "7º Prêmio", val: m7, set: setM7, holder: "3 dígitos", maxLen: 3 },
              ].map((p, idx) => (
                <div key={idx} className="space-y-1.5">
                  <Label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block truncate">
                    {p.label}
                  </Label>
                  <Input
                    placeholder={p.holder}
                    maxLength={p.maxLen || 4}

                    inputMode="numeric"
                    className={cn(
                      "font-mono font-bold text-center text-md h-10 tracking-widest",
                      p.dis
                        ? "bg-muted/60 text-primary border-primary/20"
                        : "bg-background text-foreground",
                    )}
                    value={p.val}
                    disabled={p.dis || !concursoSelecionado}
                    onChange={(e) => p.set(e.target.value.replace(/\D/g, ""))}
                  />
                </div>
              ))}
            </div>

            <Button
              className="w-full gap-2 font-bold uppercase tracking-wider text-xs h-11 bg-primary hover:bg-primary/90 mt-2 text-white"
              disabled={
                salvarResultadoMutation.isPending ||
                !concursoSelecionado ||
                !m1 ||
                !m2 ||
                !m3 ||
                !m4 ||
                !m5
              }
              onClick={() => salvarResultadoMutation.mutate()}
            >
              <CheckCircle2 className="size-4" />
              {salvarResultadoMutation.isPending
                ? "Processando e Calculando Prêmios..."
                : "Salvar e Apurar Ganhadores do Concurso"}
            </Button>
          </div>
        )}
        <div className="flex items-center gap-2 pt-2">
          <Calendar className="size-4 text-muted-foreground" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Resultados Publicados
          </h2>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {(resultsQuery.data ?? []).map((d) => {
            let prizesList: Prize[] = [];
            try {
              if (d.result) {
                const bruto = typeof d.result === "string" ? JSON.parse(d.result) : d.result;
                prizesList = bruto?.prizes || (Array.isArray(bruto) ? bruto : []);
              }
            } catch (e) {
              console.error("Falha ao decodificar JSONB do resultado:", e);
            }

            const lidarComImprimirBobina = () => {
              try {
                if (!prizesList || prizesList.length === 0) {
                  throw new Error("Aguardando digitação das milhares oficiais para este horário.");
                }

                const textoBrutoPOS = emitirLayoutImpressaoBobina(d.code || "SORTEIO", prizesList);

                const androidPrinter = (
                  window as Window & { AndroidPrinter?: { printText: (text: string) => void } }
                ).AndroidPrinter;
                if (androidPrinter?.printText) {
                  androidPrinter.printText(textoBrutoPOS);
                  toast.success("Resultado enviado para a impressora do terminal.");
                } else if (import.meta.env.DEV) {
                  // DEMO apenas em desenvolvimento: nada e impresso.
                  console.log("[DEMO bobina 58mm — nada foi impresso]");
                  console.log(textoBrutoPOS);
                  toast.info("DEMO: pré-visualização no console. Nada foi impresso.");
                } else {
                  toast.error("Impressora não disponível neste dispositivo. Nada foi impresso.");
                }
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Erro ao imprimir resultado.");
              }
            };

            return (
              <div key={d.id} className="panel p-5 bg-card border rounded-xl shadow-sm space-y-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 border-b pb-2 border-border/60">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-bold text-primary tracking-wide">
                      {d.code}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground uppercase font-medium">
                      {(d.lottery_types as { name: string }).name}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[10px] gap-1 px-2 font-bold uppercase tracking-wider text-amber-500 border-amber-500/20 hover:bg-amber-500/10"
                      onClick={lidarComImprimirBobina}
                    >
                      <Printer className="size-3" /> Imprimir Bobina
                    </Button>
                    <p className="text-[11px] font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded">
                      {dt(d.drawn_at)}
                    </p>
                  </div>
                </div>

                {/* INTERFACE CORRIGIDA: Exibe as milhares e animais salvos sempre */}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-muted-foreground border-b border-border">
                      <tr>
                        <th className="py-1.5 font-bold uppercase tracking-wider text-[10px]">
                          Prêmio
                        </th>
                        <th className="py-1.5 font-bold uppercase tracking-wider text-[10px]">
                          Milhar
                        </th>
                        <th className="py-1.5 font-bold uppercase tracking-wider text-[10px]">
                          Centena
                        </th>
                        <th className="py-1.5 font-bold uppercase tracking-wider text-[10px]">
                          Dezena
                        </th>
                        <th className="py-1.5 font-bold uppercase tracking-wider text-[10px]">
                          Grupo / Animal
                        </th>
                      </tr>
                    </thead>
                    <tbody className="font-mono divide-y divide-border/40">
                      {prizesList.map((p) => {
                        const animalInfo = ANIMAIS_BICHO[Number(p.grupo)] || {
                          nome: "Apurando",
                          emoji: "🎲",
                        };
                        return (
                          <tr key={p.position} className="hover:bg-muted/10">
                            <td className="py-2 text-foreground font-sans font-bold">
                              {p.position}º
                            </td>
                            <td className="py-2 text-primary font-bold tracking-wider">
                              {p.milhar}
                            </td>
                            <td className="py-2 text-foreground/80">{p.centena}</td>
                            <td className="py-2 text-foreground/80">{p.dezena}</td>
                            <td className="py-2 text-muted-foreground font-sans flex items-center gap-1.5">
                              <span className="text-xs">{animalInfo.emoji}</span>
                              <span className="font-mono text-[11px]">
                                G-{String(p.grupo).padStart(2, "0")}
                              </span>
                              <span className="font-medium text-foreground/70">
                                ({animalInfo.nome})
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      {prizesList.length === 0 && (
                        <tr>
                          <td
                            colSpan={5}
                            className="py-4 text-center text-xs text-muted-foreground italic font-sans"
                          >
                            Aguardando a digitação das milhares oficiais pelo administrador...
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-1 border-t border-border/60 pt-3">
                  <p className="break-all font-mono text-[9px] text-muted-foreground/70 flex items-center gap-1">
                    <FileText className="size-3 shrink-0" /> bilhetes: {d.tickets_hash || "—"}
                  </p>
                  <p className="break-all font-mono text-[9px] text-muted-foreground/70 flex items-center gap-1">
                    <FileText className="size-3 shrink-0" /> extração: {d.result_hash || "—"}
                  </p>
                </div>
              </div>
            );
          })}

          {(resultsQuery.data ?? []).length === 0 && (
            <div className="lg:col-span-2 panel p-8 text-center text-xs text-muted-foreground italic border-dashed">
              Nenhum resultado publicado hoje. Selecione um concurso aberto acima para registrar o
              primeiro sorteio.
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

export default ResultsPage;
