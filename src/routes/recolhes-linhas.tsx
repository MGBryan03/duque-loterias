import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { requireStaff } from "@/lib/require-staff";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Network, Plus, Smartphone, UserPlus, Users, Layers, RefreshCw } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/recolhes-linhas")({
  beforeLoad: requireStaff,
  head: () => ({
    meta: [
      { title: "Gerenciamento de Recolhes e Linhas — Duque Loterias" },
      {
        name: "description",
        content: "Organização estrutural de gerentes, linhas de rua, cambistas e terminais POS.",
      },
    ],
  }),
  component: RecolhesLinhasPage,
});

function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function formatarReal(valor: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);
}

function RecolhesLinhasPage() {
  const { isStaff } = useAuth();
  const qc = useQueryClient();

  // Estados dos formulários de cadastro
  const [novoRecolhe, setNovoRecolhe] = useState("");

  // 📊 EVOLUÇÃO COMERCIAL: Estados para escolher entre Porcentagem ou Valor Fixo por Linha
  const [novaLinha, setNovaLinha] = useState("");
  const [tipoComissao, setTipoComissao] = useState<"PORCENTAGEM" | "FIXO">("PORCENTAGEM");
  const [comissaoLinha, setComissaoLinha] = useState("5.00");
  const [valorFixoLinha, setValorFixoLinha] = useState("50.00");
  const [recolheSelecionadoParaLinha, setRecolheSelecionadoParaLinha] = useState("");

  const [terminalParaVincular, setTerminalParaVincular] = useState("");
  const [linhaSelecionadaParaTerminal, setLinhaSelecionadaParaTerminal] = useState("");
  const [cambistaNome, setCambistaNome] = useState("");

  // Estados dos filtros em cascata interativos
  const [recolheFiltroId, setRecolheFiltroId] = useState<string>("");
  const [linhaFiltroId, setLinhaFiltroId] = useState<string>("");

  // 📡 CONSULTA MESTRE: Puxa toda a árvore incluindo as novas regras de ganho fixo
  const estruturaQuery = useQuery({
    queryKey: ["duque-estrutura-recolhes-v4"],
    enabled: isStaff,
    queryFn: async () => {
      const [r, l, t] = await Promise.all([
        supabase.from("recolhes").select("*").order("name"),
        supabase.from("linhas").select("*, recolhes(name)").order("name"),
        supabase.from("terminals").select("*, linhas(name, recolhe_id)").order("code"),
      ]);

      const { data: usersReal } = await supabase
        .from("terminals")
        .select("cambista_atual")
        .not("cambista_atual", "is", null);

      const nomesUnicos = Array.from(
        new Set(
          [
            "cambista01",
            "teste02",
            "adm",
            ...(usersReal ?? []).map((u) => u.cambista_atual),
          ].filter(Boolean),
        ),
      );

      const operadoresMapeados = nomesUnicos.map((login, index) => ({
        id: String(index),
        username: login,
        full_name: login.toUpperCase(),
      }));

      return {
        recolhes: r.data ?? [],
        linhas: l.data ?? [],
        terminals: t.data ?? [],
        operadores: operadoresMapeados,
      };
    },
  });

  // 🛠️ MUTATION 1: Cadastrar novo Recolhe
  const cadastrarRecolhe = useMutation({
    mutationFn: async () => {
      if (!novoRecolhe.trim()) throw new Error("Informe o nome do Recolhe");
      const { error } = await supabase.from("recolhes").insert({ name: novoRecolhe.trim() });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Recolhe cadastrado com sucesso!");
      setNovoRecolhe("");
      qc.invalidateQueries({ queryKey: ["duque-estrutura-recolhes-v4"] });
    },
    onError: (e) => toast.error(e.message),
  });

  // 🛠️ MUTATION 2: Cadastrar nova Linha (Com suporte a Modo Porcentagem ou Fixo)
  const cadastrarLinha = useMutation({
    mutationFn: async () => {
      if (!novaLinha.trim() || !recolheSelecionadoParaLinha)
        throw new Error("Preencha o nome da linha e selecione o Recolhe");

      const { error } = await supabase.from("linhas").insert({
        name: novaLinha.trim(),
        recolhe_id: recolheSelecionadoParaLinha,
        tipo_comissao: tipoComissao,
        comissao_linha: tipoComissao === "PORCENTAGEM" ? Number(comissaoLinha) : null,
        valor_fixo_linha: tipoComissao === "FIXO" ? Number(valorFixoLinha) : null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Linha operacional criada com regra de pagamento própria!");
      setNovaLinha("");
      setComissaoLinha("5.00");
      setValorFixoLinha("50.00");
      qc.invalidateQueries({ queryKey: ["duque-estrutura-recolhes-v4"] });
    },
    onError: (e) => toast.error(e.message),
  });

  // 🛠️ MUTATION 3: Vincular Cambista e Máquina à Linha
  const vincularTerminalLinha = useMutation({
    mutationFn: async () => {
      if (!terminalParaVincular || !linhaSelecionadaParaTerminal || !cambistaNome.trim()) {
        throw new Error("Selecione o terminal, a linha e o cambista");
      }
      const { error } = await supabase
        .from("terminals")
        .update({ linha_id: linhaSelecionadaParaTerminal, cambista_atual: cambistaNome.trim() })
        .eq("id", terminalParaVincular);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Cambista e Terminal alocados com sucesso!");
      setCambistaNome("");
      setTerminalParaVincular("");
      setLinhaSelecionadaParaTerminal("");
      qc.invalidateQueries({ queryKey: ["duque-estrutura-recolhes-v4"] });
    },
    onError: (e) => toast.error(e.message),
  });

  // 🔓 MUTATION 4: Remove o cambista
  const desvincularTerminal = useMutation({
    mutationFn: async (terminalId: string) => {
      const { error } = await supabase
        .from("terminals")
        .update({ linha_id: null, cambista_atual: null })
        .eq("id", terminalId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Equipamento devolvido ao Estoque Geral com sucesso!");
      qc.invalidateQueries({ queryKey: ["duque-estrutura-recolhes-v4"] });
    },
    onError: (e) => toast.error("Falha ao desvincular: " + e.message),
  });

  const { data, isLoading } = estruturaQuery;

  if (isLoading || !data) {
    return (
      <AppShell
        title="Sincronizando Linhas..."
        subtitle="Mapeando árvore de gerência dos pontos de rua..."
      >
        <div className="flex items-center justify-center pt-24 text-sm text-muted-foreground italic gap-2">
          <RefreshCw className="size-4 animate-spin text-primary" />
          Carregando hierarquia nacional de operadores...
        </div>
      </AppShell>
    );
  }

  const linhasFiltradasParaExibicao = data.linhas.filter((l) => l.recolhe_id === recolheFiltroId);
  const terminaisFiltradosParaExibicao = data.terminals.filter((term) => {
    if (!recolheFiltroId) return true;
    if (!linhaFiltroId) {
      const linhasDoRecolheIds = linhasFiltradasParaExibicao.map((l) => l.id);
      return linhasDoRecolheIds.includes(term.linha_id);
    }
    return term.linha_id === linhaFiltroId;
  });
  return (
    <AppShell
      title="Gerenciamento de Recolhes e Linhas"
      subtitle="Organize a estrutura de gerência, crie ramificações de linhas e vincule os cambistas"
    >
      <div className="space-y-6">
        {/* 🏢 GRID SUPERIOR DE FORMULÁRIOS ADMINISTRATIVOS */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* PAINEL 1: CADASTRO DE RECOLHE */}
          <div className="p-5 bg-card border rounded-xl space-y-4 shadow-sm">
            <h4 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
              <Users className="size-4" /> 1. Cadastrar Novo Recolhe
            </h4>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">
                  Nome do Recolhe (Gerente)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Roberto do Centro"
                  className="w-full h-9 px-3 text-xs bg-background border rounded-lg focus:outline-none focus:border-primary/50 text-foreground"
                  value={novoRecolhe}
                  onChange={(e) => setNovoRecolhe(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="w-full h-9 bg-primary text-primary-foreground text-xs font-bold rounded-lg hover:opacity-90 flex items-center justify-center gap-1.5 mt-2 disabled:opacity-50"
                disabled={cadastrarRecolhe.isPending || !novoRecolhe.trim()}
                onClick={() => cadastrarRecolhe.mutate()}
              >
                <Plus className="size-4" /> Salvar Recolhe
              </button>
            </div>
          </div>

          {/* PAINEL 2: CADASTRO DE LINHA OPERACIONAL (PORCENTAGEM OU VALOR FIXO) */}
          <div className="p-5 bg-card border rounded-xl space-y-4 shadow-sm">
            <h4 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
              <Layers className="size-4" /> 2. Abrir Nova Linha de Rua
            </h4>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">
                  Nome da Linha
                </label>
                <input
                  type="text"
                  placeholder="Ex: Linha da Baixa da Feira"
                  className="w-full h-9 px-3 text-xs bg-background border rounded-lg focus:outline-none focus:border-primary/50 text-foreground"
                  value={novaLinha}
                  onChange={(e) => setNovaLinha(e.target.value)}
                />
              </div>

              {/* MODO DE GANHO DA LINHA */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">
                  Modo de Ganho da Rota
                </label>
                <div className="flex bg-muted p-1 rounded-lg border border-border/40">
                  <button
                    type="button"
                    className={cn(
                      "flex-1 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-md transition-all",
                      tipoComissao === "PORCENTAGEM"
                        ? "bg-background border border-border shadow-xs text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                    onClick={() => setTipoComissao("PORCENTAGEM")}
                  >
                    Porcentagem (%)
                  </button>
                  <button
                    type="button"
                    className={cn(
                      "flex-1 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-md transition-all",
                      tipoComissao === "FIXO"
                        ? "bg-background border border-border shadow-xs text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                    onClick={() => setTipoComissao("FIXO")}
                  >
                    Valor Fixo (R$)
                  </button>
                </div>
              </div>

              {/* CAMPO ADAPTATIVO */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">
                  {tipoComissao === "PORCENTAGEM"
                    ? "Comissão Desta Linha (%)"
                    : "Valor Diário Fixo (R$)"}
                </label>
                <input
                  type="number"
                  step="0.01"
                  className="w-full h-9 px-3 text-xs bg-background border rounded-lg focus:outline-none focus:border-primary/50 font-mono text-foreground"
                  value={tipoComissao === "PORCENTAGEM" ? comissaoLinha : valorFixoLinha}
                  onChange={(e) =>
                    tipoComissao === "PORCENTAGEM"
                      ? setComissaoLinha(e.target.value)
                      : setValorFixoLinha(e.target.value)
                  }
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">
                  Vincular ao Recolhe Mestre
                </label>
                <select
                  className="w-full h-9 px-2 text-xs bg-background border rounded-lg focus:outline-none focus:border-primary/50 text-foreground font-sans font-bold"
                  value={recolheSelecionadoParaLinha}
                  onChange={(e) => setRecolheSelecionadoParaLinha(e.target.value)}
                >
                  <option value="">-- Selecione o Dono da Linha --</option>
                  {(data?.recolhes ?? []).map((r) => (
                    <option key={r.id} value={r.id}>
                      🏢 {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                className="w-full h-9 bg-primary text-primary-foreground text-xs font-bold rounded-lg hover:opacity-90 flex items-center justify-center gap-1.5 mt-2"
                disabled={
                  cadastrarLinha.isPending || !novaLinha.trim() || !recolheSelecionadoParaLinha
                }
                onClick={() => cadastrarLinha.mutate()}
              >
                <Plus className="size-4" /> Criar Linha Operacional
              </button>
            </div>
          </div>

          {/* PAINEL 3: ALOCAR CAMBISTA E TERMINAL */}
          <div className="p-5 bg-card border rounded-xl space-y-4 shadow-sm">
            <h4 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
              <UserPlus className="size-4" /> 3. Alocar Cambista e Terminal
            </h4>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">
                  Selecionar Cambista Oficial
                </label>
                <select
                  className="w-full h-9 px-2 text-xs bg-background border rounded-lg focus:outline-none focus:border-primary/50 text-foreground font-sans font-bold"
                  value={cambistaNome}
                  onChange={(e) => setCambistaNome(e.target.value)}
                >
                  <option value="">-- Escolha o Operador de Rua --</option>
                  {(data?.operadores ?? []).map((op) => (
                    <option key={op.id} value={op.username}>
                      👤 {op.username}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-muted-foreground uppercase">
                    Aparelho POS
                  </label>
                  <select
                    className="w-full h-9 px-1 text-xs bg-background border rounded-lg focus:outline-none focus:border-primary/50 font-mono text-foreground"
                    value={terminalParaVincular}
                    onChange={(e) => setTerminalParaVincular(e.target.value)}
                  >
                    <option value="">-- Terminal --</option>
                    {(data?.terminals ?? []).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-muted-foreground uppercase">
                    Destino da Linha
                  </label>
                  <select
                    className="w-full h-9 px-1 text-xs bg-background border rounded-lg focus:outline-none focus:border-primary/50 text-foreground font-sans font-bold"
                    value={linhaSelecionadaParaTerminal}
                    onChange={(e) => setLinhaSelecionadaParaTerminal(e.target.value)}
                  >
                    <option value="">-- Alocar na Linha --</option>
                    {(data?.linhas ?? []).map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({l.recolhes?.name})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="button"
                className="w-full h-9 bg-primary text-primary-foreground text-xs font-bold rounded-lg hover:opacity-90 flex items-center justify-center gap-1.5 mt-2"
                disabled={
                  vincularTerminalLinha.isPending ||
                  !terminalParaVincular ||
                  !linhaSelecionadaParaTerminal ||
                  !cambistaNome.trim()
                }
                onClick={() => vincularTerminalLinha.mutate()}
              >
                <Smartphone className="size-4" /> Efetivar Alocação na Rua
              </button>
            </div>
          </div>
        </div>
        {/* 📋 MAPA INTERATIVO: SISTEMA DE FILTROS EM CASCATA POR ABAS EXPANDIDAS */}
        <div className="p-5 bg-card border rounded-xl shadow-sm space-y-5 animate-in fade-in duration-200">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-1.5">
              <Network className="size-4 text-primary" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Mapa de Distribuição de Hardware e Linhas Operacionais (Duque Loterias)
              </h3>
            </div>
            <button
              type="button"
              className="text-[10px] font-bold uppercase text-primary hover:underline font-mono"
              onClick={() => {
                setRecolheFiltroId("");
                setLinhaFiltroId("");
              }}
            >
              🔄 Limpar Filtros / Ver Tudo
            </button>
          </div>

          {/* 🏢 CAMADA 1: SELETOR DE BOTÕES DE RECOLHES (GERENTES MASTERS) */}
          <div className="space-y-1.5">
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
              1. Escolha o Recolhe / Gerente Responsável:
            </span>
            <div className="flex flex-wrap gap-1.5 p-2 bg-muted/20 border border-border/40 rounded-lg">
              <button
                type="button"
                className={`h-8 text-xs font-bold uppercase tracking-wide px-3.5 rounded-md border transition-all ${
                  recolheFiltroId === ""
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "bg-background text-foreground hover:bg-muted/40"
                }`}
                onClick={() => {
                  setRecolheFiltroId("");
                  setLinhaFiltroId("");
                }}
              >
                📦 Estoque Geral
              </button>
              {(data?.recolhes ?? []).map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  className={`h-8 text-xs font-bold uppercase tracking-wide px-3.5 rounded-md border transition-all ${
                    recolheFiltroId === rec.id
                      ? "bg-indigo-600 text-white shadow-sm scale-[1.01]"
                      : "bg-background text-foreground hover:bg-muted/40"
                  }`}
                  onClick={() => {
                    setRecolheFiltroId(rec.id);
                    setLinhaFiltroId("");
                  }}
                >
                  🏢 {rec.name}
                </button>
              ))}
            </div>
          </div>
          {/* 📍 CAMADA 2: SELETOR DE ABAS DE LINHAS (SÓ APARECE SE TIVER RECOLHE ATIVO) */}
          {recolheFiltroId && (
            <div className="space-y-1.5 animate-in slide-in-from-top-1 duration-200">
              <span className="text-[10px] uppercase font-bold text-indigo-500 tracking-wider block">
                2. Selecione a Linha Operacional deste Gerente:
              </span>
              <div className="flex flex-wrap gap-1.5 p-2 bg-indigo-500/5 border border-indigo-500/10 rounded-lg">
                <button
                  type="button"
                  className={`h-7 text-xs font-semibold uppercase tracking-wide px-3 rounded-md border transition-all ${
                    linhaFiltroId === ""
                      ? "bg-neutral-800 text-white shadow-xs"
                      : "bg-background text-foreground hover:bg-muted/30"
                  }`}
                  onClick={() => setLinhaFiltroId("")}
                >
                  📍 Ver Todas as Linhas
                </button>
                {linhasFiltradasParaExibicao.map((linha) => (
                  <button
                    key={linha.id}
                    type="button"
                    className={`h-7 text-xs font-semibold uppercase tracking-wide px-3 rounded-md border transition-all ${
                      linhaFiltroId === linha.id
                        ? "bg-emerald-600 text-white shadow-xs scale-[1.01]"
                        : "bg-background text-foreground hover:bg-muted/30"
                    }`}
                    onClick={() => setLinhaFiltroId(linha.id)}
                  >
                    🚀 {linha.name} (
                    {linha.tipo_comissao === "FIXO"
                      ? `${formatarReal(linha.valor_fixo_linha || 0)} Fixo`
                      : `${linha.comissao_linha || "5.00"}%`}
                    )
                  </button>
                ))}
                {linhasFiltradasParaExibicao.length === 0 && (
                  <span className="text-xs text-muted-foreground italic p-1 font-sans">
                    Nenhuma linha operacional aberta para este gerente ainda...
                  </span>
                )}
              </div>
            </div>
          )}
          {/* 📊 CAMADA 3: TABELA FILTRADA COM COLUNA DE AÇÕES DE DESVÍNCULO */}
          <div className="overflow-x-auto pt-2">
            <div className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider pb-1.5 pl-1">
              3. Terminais POS e Operadores Filtrados no Setor:
            </div>
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="text-[10px] uppercase font-bold text-muted-foreground border-b border-border pb-2 bg-muted/20">
                  <th className="p-3">Recolhe Mestre</th>
                  <th className="p-3">Linha / Rota</th>
                  <th className="p-3 font-mono">Cód. Terminal Físico</th>
                  <th className="p-3 font-sans">Operador / Cambista Alocado</th>
                  <th className="p-3 text-center">Status do Equipamento</th>
                  <th className="p-3 text-right pr-4">Ações Contábeis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40 font-mono">
                {(terminaisFiltradosParaExibicao ?? []).map((term) => {
                  const linhaObjeto = (data?.linhas ?? []).find((l) => l.id === term.linha_id);
                  const nomeRecolhe = linhaObjeto?.recolhes?.name || "❌ ESTOQUE GERAL";
                  const nomeLinha = linhaObjeto?.name || "⚠️ SEM LINHA (AVULSA)";

                  return (
                    <tr key={term.id} className="hover:bg-muted/30 transition-colors">
                      <td className="p-3 font-sans font-bold text-foreground/90">{nomeRecolhe}</td>
                      <td className="p-3 font-sans text-muted-foreground font-semibold">
                        {nomeLinha}
                      </td>
                      <td className="p-3 font-mono font-black text-indigo-600">{term.code}</td>
                      <td className="p-3 font-sans font-bold text-foreground">
                        {term.cambista_atual ? `👤 ${term.cambista_atual}` : "👤 — DISPONÍVEL —"}
                      </td>
                      <td className="p-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-sans ${
                            term.linha_id
                              ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
                              : "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                          }`}
                        >
                          {term.linha_id ? "OPERANDO RUA" : "LIVRE NO ESTOQUE"}
                        </span>
                      </td>
                      <td className="p-3 text-right pr-4">
                        {term.linha_id ? (
                          <button
                            type="button"
                            className="h-6 px-2 text-[10px] font-bold uppercase tracking-wide bg-rose-500/10 text-rose-500 border border-rose-500/20 rounded hover:bg-rose-500 hover:text-white transition-all active:scale-95 disabled:opacity-50"
                            disabled={desvincularTerminal.isPending}
                            onClick={() => {
                              if (
                                confirm(
                                  `Deseja realmente desvincular o cambista ${term.cambista_atual} e remover esta máquina da linha de rua?`,
                                )
                              ) {
                                desvincularTerminal.mutate(term.id);
                              }
                            }}
                          >
                            ❌ Desvincular
                          </button>
                        ) : (
                          <span className="text-[10px] text-muted-foreground italic font-sans pr-2">
                            Disponível
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {terminaisFiltradosParaExibicao.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-xs text-muted-foreground italic font-sans border border-dashed rounded-xl"
                    >
                      Nenhum hardware ou cambista alocado neste filtro de setor...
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

// Componente de botão nativo encapsulado para segurança das tags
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

export default RecolhesLinhasPage;
