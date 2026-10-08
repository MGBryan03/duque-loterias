import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Network, Plus, ShieldAlert, Smartphone, UserPlus, Users, Layers, RefreshCw } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/recolhes-linhas")({
  head: () => ({
    meta: [
      { title: "Gerenciamento de Recolhes e Linhas — Duque Loterias" },
      { name: "description", content: "Organização estrutural de gerentes, linhas de rua, cambistas e terminais POS." },
    ],
  }),
  component: RecolhesLinhasPage,
});

function RecolhesLinhasPage() {
  const qc = useQueryClient();

  // Estados dos formulários de cadastro
  const [novoRecolhe, setNovoRecolhe] = useState("");
  const [comissaoGerente, setComissaoGerente] = useState("5.00");
  
  const [novaLinha, setNovaLinha] = useState("");
  const [recolheSelecionadoParaLinha, setRecolheSelecionadoParaLinha] = useState("");

  const [terminalParaVincular, setTerminalParaVincular] = useState("");
  const [linhaSelecionadaParaTerminal, setLinhaSelecionadaParaTerminal] = useState("");
  const [cambistaNome, setCambistaNome] = useState("");

  // 📡 CONSULTA MESTRE: Puxa toda a árvore estrutural do banco de dados
  const estruturaQuery = useQuery({
    queryKey: ["duque-estrutura-recolhes"],
    queryFn: async () => {
      const [r, l, t] = await Promise.all([
        supabase.from("recolhes").select("*").order("name"),
        supabase.from("linhas").select("*, recolhes(name)"),
        supabase.from("terminals").select("*, linhas(name, recolhe_id)").order("code"),
      ]);

      return {
        recolhes: r.data ?? [],
        linhas: l.data ?? [],
        terminals: t.data ?? []
      };
    }
  });

  // 🛠️ MUTATION 1: Cadastrar novo Recolhe (Gerente Master)
  const cadastrarRecolhe = useMutation({
    mutationFn: async () => {
      if (!novoRecolhe.trim()) throw new Error("Informe o nome do Recolhe");
      const { error } = await supabase
        .from("recolhes")
        .insert({ name: novoRecolhe.trim(), comissao_gerente: Number(comissaoGerente) });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Recolhe cadastrado com sucesso!");
      setNovoRecolhe("");
      qc.invalidateQueries({ queryKey: ["duque-estrutura-recolhes"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  // 🛠️ MUTATION 2: Cadastrar nova Linha de Recolhimento amarrada a um Gerente
  const cadastrarLinha = useMutation({
    mutationFn: async () => {
      if (!novaLinha.trim() || !recolheSelecionadoParaLinha) throw new Error("Preencha o nome da linha e selecione o Recolhe mestre");
      const { error } = await supabase
        .from("linhas")
        .insert({ name: novaLinha.trim(), recolhe_id: recolheSelecionadoParaLinha });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Linha operacional criada!");
      setNovaLinha("");
      qc.invalidateQueries({ queryKey: ["duque-estrutura-recolhes"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  // 🛠️ MUTATION 3: Vincular a Máquina e o Cambista a uma Linha específica
  const vincularTerminalLinha = useMutation({
    mutationFn: async () => {
      if (!terminalParaVincular || !linhaSelecionadaParaTerminal || !cambistaNome.trim()) {
        throw new Error("Selecione o terminal, a linha e digite o nome do cambista");
      }
      const { error } = await supabase
        .from("terminals")
        .update({ linha_id: linhaSelecionadaParaTerminal, cambista_atual: cambistaNome.trim() })
        .eq("id", terminalParaVincular);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Cambista e Terminal vinculados à linha com sucesso!");
      setCambistaNome(""); setTerminalParaVincular("");
      qc.invalidateQueries({ queryKey: ["duque-estrutura-recolhes"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const { data, isLoading } = estruturaQuery;
  if (isLoading || !data) {
    return (
      <AppShell title="Sincronizando Linhas..." subtitle="Mapeando árvore de gerência dos pontos de rua...">
        <div className="flex items-center justify-center pt-24 text-sm text-muted-foreground italic gap-2">
          <RefreshCw className="size-4 animate-spin text-primary" />
          Carregando hierarquia nacional de operadores...
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Gerenciamento de Recolhes e Linhas"
      subtitle="Organize a estrutura de gerência, crie ramificações de linhas e vincule os cambistas"
    >
      <div className="space-y-6">
        
        {/* 🏢 GRID SUPERIOR DE FORMULÁRIOS ADMINISTRATIVOS */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          
          {/* PAINEL 1: CADASTRO DE RECOLHE (GERENTE MASTER) */}
          <div className="panel p-5 bg-card border rounded-xl space-y-4 shadow-sm">
            <h4 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
              <Users className="size-4" /> 1. Cadastrar Novo Recolhe
            </h4>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">Nome do Recolhe (Gerente)</label>
                <input
                  type="text"
                  placeholder="Ex: Roberto do Centro"
                  className="w-full h-9 px-3 text-xs bg-background border rounded-lg focus:outline-none focus:border-primary/50"
                  value={novoRecolhe}
                  onChange={(e) => setNovoRecolhe(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">Comissão Gerencial (%)</label>
                <input
                  type="number"
                  placeholder="5.00"
                  step="0.01"
                  className="w-full h-9 px-3 text-xs bg-background border rounded-lg focus:outline-none focus:border-primary/50 font-mono"
                  value={comissaoGerente}
                  onChange={(e) => setComissaoGerente(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="w-full h-9 bg-primary text-primary-foreground text-xs font-bold rounded-lg hover:opacity-90 flex items-center justify-center gap-1.5 mt-2"
                disabled={cadastrarRecolhe.isPending || !novoRecolhe.trim()}
                onClick={() => cadastrarRecolhe.mutate()}
              >
                <Plus className="size-4" /> Salvar Recolhe
              </button>
            </div>
          </div>

          {/* PAINEL 2: CADASTRO DE LINHA OPERACIONAL */}
          <div className="panel p-5 bg-card border rounded-xl space-y-4 shadow-sm">
            <h4 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
              <Layers className="size-4" /> 2. Abrir Nova Linha de Rua
            </h4>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">Nome da Linha</label>
                <input
                  type="text"
                  placeholder="Ex: Linha da Baixa da Feira"
                  className="w-full h-9 px-3 text-xs bg-background border rounded-lg focus:outline-none focus:border-primary/50"
                  value={novaLinha}
                  onChange={(e) => setNovaLinha(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">Vincular ao Recolhe Mestre</label>
                <select
                  className="w-full h-9 px-2 text-xs bg-background border rounded-lg focus:outline-none focus:border-primary/50"
                  value={recolheSelecionadoParaLinha}
                  onChange={(e) => setRecolheSelecionadoParaLinha(e.target.value)}
                >
                  <option value="">-- Selecione o Dono da Linha --</option>
                  {data.recolhes.map((r: any) => (
                    <option key={r.id} value={r.id}>{r.name} ({r.comissao_gerente}%)</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                className="w-full h-9 bg-primary text-primary-foreground text-xs font-bold rounded-lg hover:opacity-90 flex items-center justify-center gap-1.5 mt-2"
                disabled={cadastrarLinha.isPending || !novaLinha.trim() || !recolheSelecionadoParaLinha}
                onClick={() => cadastrarLinha.mutate()}
              >
                <Plus className="size-4" /> Criar Linha Operacional
              </button>
            </div>
          </div>

          {/* PAINEL 3: VINCULAR CAMBISTA E MÁQUINA À LINHA */}
          <div className="panel p-5 bg-card border rounded-xl space-y-4 shadow-sm">
            <h4 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
              <UserPlus className="size-4" /> 3. Alocar Cambista e Terminal
            </h4>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">Nome do Cambista</label>
                <input
                  type="text"
                  placeholder="Ex: cambista01"
                  className="w-full h-9 px-3 text-xs bg-background border rounded-lg focus:outline-none focus:border-primary/50"
                  value={cambistaNome}
                  onChange={(e) => setCambistaNome(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-muted-foreground uppercase">Aparelho POS</label>
                  <select
                    className="w-full h-9 px-1 text-xs bg-background border rounded-lg focus:outline-none focus:border-primary/50 font-mono"
                    value={terminalParaVincular}
                    onChange={(e) => setTerminalParaVincular(e.target.value)}
                  >
                    <option value="">-- Terminal --</option>
                    {data.terminals.map((t: any) => (
                      <option key={t.id} value={t.id}>{t.code}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-muted-foreground uppercase">Destino da Linha</label>
                  <select
                    className="w-full h-9 px-1 text-xs bg-background border rounded-lg focus:outline-none focus:border-primary/50"
                    value={linhaSelecionadaParaTerminal}
                    onChange={(e) => setLineSelecionadaParaTerminal ? setLinhaSelecionadaParaTerminal(e.target.value) : setLinhaSelecionadaParaTerminal(e.target.value)}
                  >
                    <option value="">-- Alocar na Linha --</option>
                    {data.linhas.map((l: any) => (
                      <option key={l.id} value={l.id}>{l.name} ({l.recolhes?.name})</option>
                  ))}
                  </select>
                </div>
              </div>
              <button
                type="button"
                className="w-full h-9 bg-primary text-primary-foreground text-xs font-bold rounded-lg hover:opacity-90 flex items-center justify-center gap-1.5 mt-2"
                disabled={vincularTerminalLinha.isPending || !terminalParaVincular || !linhaSelecionadaParaTerminal || !cambistaNome.trim()}
                onClick={() => vincularTerminalLinha.mutate()}
              >
                <Smartphone className="size-4" /> Efetivar Alocação na Rua
              </button>
            </div>
          </div>

        </div>
        {/* 📋 TABELA ÁRVORE: MAPEAMENTO GERAL DE LINHAS E RECOLHES ATIVOS */}
        <div className="p-5 bg-card border rounded-xl shadow-sm space-y-4">
          <div className="flex items-center gap-1.5 border-b border-border pb-3">
            <Network className="size-4 text-primary" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Mapa de Distribuição de Hardware e Linhas Operacionais (Duque Loterias)
            </h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="text-[10px] uppercase font-bold text-muted-foreground border-b border-border pb-2 bg-muted/20">
                  <th className="p-3">Recolhe Responsável</th>
                  <th className="p-3">Linha Operacional</th>
                  <th className="p-3 font-mono">Cód. Terminal Físico</th>
                  <th className="p-3 font-sans">Operador / Cambista Alocado</th>
                  <th className="p-3 text-right">Status do Equipamento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40 font-mono">
                {data.terminals.map((term: any) => {
                  // Decodifica a qual recolhe mestre essa máquina responde de forma indireta
                  const linhaObjeto = data.linhas.find((l: any) => l.id === term.linha_id);
                  const nomeRecolhe = linhaObjeto ? linhaObjeto.recolhes?.name : "❌ SEM RECOLHE MESTRE";
                  const nomeLinha = linhaObjeto ? linhaObjeto.name : "⚠️ MÁQUINA AVULSA (SEM LINHA)";

                  return (
                    <tr key={term.id} className="hover:bg-muted/30 transition-colors">
                      <td className="p-3 font-sans font-bold text-foreground/90">
                        {nomeRecolhe}
                      </td>
                      <td className="p-3 font-sans text-muted-foreground font-semibold">
                        📍 {nomeLinha}
                      </td>
                      <td className="p-3 font-mono font-black text-indigo-600">
                        {term.code}
                      </td>
                      <td className="p-3 font-sans font-bold text-foreground">
                        {term.cambista_atual ? `👤 ${term.cambista_atual}` : "👤 — AGUARDANDO —"}
                      </td>
                      <td className="p-3 text-right">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-sans ${
                          term.linha_id ? "bg-emerald-500/10 text-emerald-500" : "bg-amber-500/10 text-amber-500"
                        }`}>
                          {term.linha_id ? "VINCULADO" : "LIVRE NO ESTOQUE"}
                        </span>
                      </td>
                    </tr>
                  );
                })}

                {data.terminals.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-muted-foreground italic font-sans">
                      Nenhuma máquina provisionada no servidor para exibição da árvore...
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

export default RecolhesLinhasPage;