import { createFileRoute } from "@tanstack/react-router";
import { requireStaff } from "@/lib/require-staff";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  KeyRound,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Users,
  UserPlus,
  ToggleLeft,
  ToggleRight,
  Calendar,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { ReceiptPreview } from "@/components/ReceiptPreview";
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
import { brl, friendlyError } from "@/lib/format";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

import { PrinterFactory } from "@/lib/printers/printer_factory";
import type { ReceiptLayout } from "@/lib/printers/printer_service";

export const Route = createFileRoute("/settings")({
  beforeLoad: requireStaff,
  head: () => ({
    meta: [
      { title: "Configurações e Auditoria de Caixa — Duque Loterias" },
      {
        name: "description",
        content:
          "Gerencie hardware POS, comissões de cambistas e feche relatórios históricos congelados.",
      },
    ],
  }),
  component: SettingsPage,
});

// PADRONIZAÇÃO EXATA: O layout mestre de amostragem agora utiliza a chave bet_data estruturada
const SAMPLE = {
  ticketNumber: "20260919-AB12CD34EF",
  verificationCode: "9F2C71A0B3D8",
  securityHash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  drawCode: "MEGA-DEMO-01",
  lotteryName: "Mega — 6 dezenas",
  betSummary: ["04 - 11 - 23 - 35 - 42 - 58"],
  amount: 2.5,
  issuedAt: "19/09/2026 20:41:03",
  retailerName: "AMOSTRA DEMO — Duque Loterias",
  terminalCode: "POS-01",
  drawAt: "19/09/2026 21:00:00",
  bet_data: { game: "MEGA", numbers: [4, 11, 23, 35, 42, 58] },
};
function SettingsPage() {
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const [terminalId, setTerminalId] = useState("");
  const [sdk, setSdk] = useState("COMPROVANTE_PADRAO");
  const [pin, setPin] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [layout, setLayout] = useState<ReceiptLayout | null>(null);

  const [rates, setRates] = useState<Record<string, string>>({});
  const [limits, setLimits] = useState<Record<string, string>>({});

  const [newNovoNome, setNewNovoNome] = useState("");
  const [newUsuario, setNewUsuario] = useState("");
  const [newSenha, setNewSenha] = useState("");
  const [newTerminalLink, setNewTerminalLink] = useState("");

  const [dataFiltro, setDataFiltro] = useState(() => new Date().toISOString().split("T")[0]);

  // O PIN e apenas uma confirmacao local adicional da tela.
  // Nenhuma impressao (real ou simulada) e disparada a partir daqui:
  // a pre-visualizacao ao lado e uma amostra DEMO, sem valor operacional.
  const desbloquearComPin = () => {
    if (pin.length < 4) {
      toast.error("Informe um PIN com pelo menos 4 dígitos");
      return;
    }
    setUnlocked(true);
  };

  const terminals = useQuery({
    queryKey: ["settings-terminals"],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("terminals")
        .select("id,code,sdk_code,printer_status,max_cash_limit")
        .order("code");
      if (error) throw error;

      const initialLimits: Record<string, string> = {};
      (data ?? []).forEach((t) => {
        initialLimits[t.id] = String(t.max_cash_limit || "1000.00");
      });
      setLimits((prev) => ({ ...initialLimits, ...prev }));
      return data ?? [];
    },
  });

  const commissions = useQuery({
    queryKey: ["terminal-commissions-list"],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from("terminal_commissions").select("*");
      if (error) throw error;

      const initialRates: Record<string, string> = {};
      (data ?? []).forEach((c) => {
        initialRates[c.terminal_id] = String(c.commission_rate);
      });
      setRates((prev) => ({ ...initialRates, ...prev }));
      return data ?? [];
    },
  });

  const cambistasList = useQuery({
    queryKey: ["banca-cambistas-list"],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("banca_cambistas")
        .select("id, usuario, nome_completo, status, terminal_id, terminals(code)")
        .order("nome_completo");
      if (error) throw error;
      return data ?? [];
    },
  });

  const ledgerReport = useQuery({
    queryKey: ["banca-ledger-history", dataFiltro],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("banca_daily_ledger")
        .select(
          "id, data_referencia, terminal_codigo, vendas_brutas, comissoes_retidas, premios_pagos, saldo_congelado_banca, snapshot_hash, banca_cambistas(nome_completo, usuario)",
        )
        .eq("data_referencia", dataFiltro);
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    const firstTerminal = terminals.data?.[0];
    if (!terminalId && firstTerminal) {
      setTerminalId(firstTerminal.id);
      setSdk(firstTerminal.sdk_code);
    }
  }, [terminals.data, terminalId]);

  useEffect(() => {
    const printer = PrinterFactory.create(sdk);
    printer.initialize().then(() => printer.printTicket(SAMPLE).then(setLayout));
  }, [sdk]);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("set_printer_sdk", {
        _terminal_id: terminalId,
        _sdk_code: sdk,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("SDK ativado para o terminal");
      qc.invalidateQueries({ queryKey: ["settings-terminals"] });
    },
    onError: (e: Error) => toast.error(friendlyError(e.message)),
  });

  const saveTerminalRules = useMutation({
    mutationFn: async ({ tId, rate, limit }: { tId: string; rate: number; limit: number }) => {
      const updateComm = supabase
        .from("terminal_commissions")
        .upsert({ terminal_id: tId, commission_rate: rate }, { onConflict: "terminal_id" });

      const updateLimit = supabase
        .from("terminals")
        .update({ max_cash_limit: limit })
        .eq("id", tId);

      const [resComm, resLimit] = await Promise.all([updateComm, updateLimit]);
      if (resComm.error) throw resComm.error;
      if (resLimit.error) throw resLimit.error;
    },
    onSuccess: () => {
      toast.success("Regras financeiras salvas com sucesso!");
      qc.invalidateQueries({ queryKey: ["terminal-commissions-list"] });
      qc.invalidateQueries({ queryKey: ["settings-terminals"] });
    },
    onError: (e: Error) => toast.error(friendlyError(e.message)),
  });

  const createCambista = useMutation({
    mutationFn: async () => {
      throw new Error(
        "Cadastro desativado até a migration 0004 ser aplicada e a credencial do operador ser provisionada com hash no servidor.",
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleCambistaStatus = useMutation({
    mutationFn: async ({ cId, currentStatus }: { cId: string; currentStatus: string }) => {
      const { error } = await supabase
        .from("banca_cambistas")
        .update({ status: currentStatus === "ATIVO" ? "BLOQUEADO" : "ATIVO" })
        .eq("id", cId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Status do operador updated!");
      qc.invalidateQueries({ queryKey: ["banca-cambistas-list"] });
    },
    onError: (e: Error) => toast.error(friendlyError(e.message)),
  });
  return (
    <AppShell
      title="Configurações · Hardware · Impressora"
      subtitle="Área restrita a administradores"
      adminOnly
    >
      {!isAdmin ? (
        <div className="panel flex items-start gap-3 p-5">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <div>
            <p className="text-sm font-medium">Acesso restrito</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Somente ADMIN ou SUPER_ADMIN podem acessar as regras globais da plataforma.
            </p>
          </div>
        </div>
      ) : !unlocked ? (
        <div className="panel max-w-sm space-y-3 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="size-4 text-primary" aria-hidden /> Confirmação adicional
          </h2>
          <p className="text-sm text-muted-foreground">
            Digite o PIN operacional para liberar as configurações de hardware, limites e cambistas.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="pin">PIN</Label>
            <Input
              id="pin"
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
          </div>
          <Button className="w-full" onClick={desbloquearComPin}>
            Acessar Painel de Controle
          </Button>
          <p className="text-[11px] text-muted-foreground">
            O PIN é uma segunda barreira de operação local para proteção de caixa.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="space-y-4">
            {/* CARD 1: CONFIGURAÇÃO DE IMPRESSORA POS */}
            <div className="panel space-y-4 p-5">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Printer className="size-4 text-primary" /> Ativação de SDK POS
              </h3>
              <div className="space-y-1.5">
                <Label>Terminal</Label>
                <Select
                  value={terminalId}
                  onValueChange={(v) => {
                    setTerminalId(v);
                    const t = (terminals.data ?? []).find((x) => x.id === v);
                    if (t) setSdk(t.sdk_code);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {(terminals.data ?? []).map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.code} — {t.sdk_code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Código de ativação do SDK</Label>
                <Select value={sdk} onValueChange={setSdk}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o Driver" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="COMPROVANTE_PADRAO">Comprovante Padrão</SelectItem>
                    <SelectItem value="GERTEC10">Driver Gertec GPOS700</SelectItem>
                    <SelectItem value="SUNMI20">Driver Sunmi V2 / T2</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Button className="w-full" onClick={() => save.mutate()} disabled={save.isPending}>
                {save.isPending ? "Salvando..." : "Salvar Configuração no Servidor"}
              </Button>
            </div>
            {/* CARD 2: GERENCIAMENTO AVANÇADO DE COMISSÕES E LIMITES DE CRÉDITO */}
            <div className="panel space-y-4 p-5">
              <div className="flex items-center justify-between border-b pb-2">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <ShieldCheck className="size-4 text-emerald-500" /> Regras Financeiras e Limites
                  de Caixa
                </h3>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-muted-foreground uppercase tracking-wider border-b border-border">
                    <tr>
                      <th className="py-2">Máquina POS</th>
                      <th className="py-2 text-center">Comissão (%)</th>
                      <th className="py-2 text-center">Limite Diário (R$)</th>
                      <th className="py-2 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {(terminals.data ?? []).map((t) => {
                      const currentRate = rates[t.id] || "10.00";
                      const currentLimit = limits[t.id] || "1000.00";
                      return (
                        <tr key={t.id} className="hover:bg-muted/30">
                          <td className="py-3 font-mono font-bold text-primary">{t.code}</td>
                          <td className="py-3 px-2 max-w-[6rem]">
                            <Input
                              type="number"
                              step="0.5"
                              min="0"
                              max="100"
                              className="h-8 font-mono text-center text-xs"
                              value={currentRate}
                              onChange={(e) =>
                                setRates((prev) => ({ ...prev, [t.id]: e.target.value }))
                              }
                            />
                          </td>
                          <td className="py-3 px-2 max-w-[7rem]">
                            <Input
                              type="number"
                              step="50"
                              min="0"
                              className="h-8 font-mono text-center text-xs font-semibold text-emerald-600"
                              value={currentLimit}
                              onChange={(e) =>
                                setLimits((prev) => ({ ...prev, [t.id]: e.target.value }))
                              }
                            />
                          </td>
                          <td className="py-3 text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px] border-emerald-500/30 text-emerald-500 hover:bg-emerald-500 hover:text-white font-medium"
                              disabled={saveTerminalRules.isPending}
                              onClick={() => {
                                const numericRate = Number(rates[t.id] || 10.0);
                                const numericLimit = Number(limits[t.id] || 1000.0);
                                saveTerminalRules.mutate({
                                  tId: t.id,
                                  rate: numericRate,
                                  limit: numericLimit,
                                });
                              }}
                            >
                              Aplicar
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            {/* CARD 3: CENTRAL DE CADASTRO E GERENCIAMENTO DE CAMBISTAS */}
            <div className="panel space-y-5 p-5 border border-primary/20 bg-primary/5">
              <div className="flex items-center justify-between border-b pb-2 border-primary/10">
                <h3 className="text-sm font-bold flex items-center gap-2 text-primary">
                  <Users className="size-4" /> Gestão de Cambistas / Operadores de Máquinas
                </h3>
              </div>

              <div className="bg-background/60 p-4 rounded-lg border border-border/80 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <UserPlus className="size-3.5 text-primary" /> Registrar Novo Operador de Rua
                </h4>
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4 items-end">
                  <div className="space-y-1.5">
                    <Label className="text-[11px]">Nome Completo</Label>
                    <Input
                      placeholder="Ex: Carlos Silva Centro"
                      className="h-8 text-xs"
                      value={newNovoNome}
                      onChange={(e) => setNewNovoNome(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[11px]">Usuário (Acesso POS)</Label>
                    <Input
                      placeholder="Usuário do operador"
                      className="h-8 text-xs font-mono"
                      value={newUsuario}
                      onChange={(e) => setNewUsuario(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[11px]">Senha Numérica rápida</Label>
                    <Input
                      type="password"
                      placeholder="Senha do operador"
                      className="h-8 text-xs font-mono"
                      value={newSenha}
                      onChange={(e) => setNewSenha(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[11px]">Vincular Máquina POS</Label>
                    <Select value={newTerminalLink} onValueChange={setNewTerminalLink}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Opcional" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Nenhuma</SelectItem>
                        {(terminals.data ?? []).map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            Terminal {t.code}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button
                  size="sm"
                  className="w-full h-8 text-xs font-bold gap-1.5 mt-2"
                  disabled
                  onClick={() => createCambista.mutate()}
                >
                  Cadastro desativado até credencial com hash no servidor
                </Button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-muted-foreground uppercase tracking-wider border-b border-border">
                    <tr>
                      <th className="py-2">Operador / Nome</th>
                      <th className="py-2">Login POS</th>
                      <th className="py-2">Terminal</th>
                      <th className="py-2 text-center">Status</th>
                      <th className="py-2 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {(cambistasList.data ?? []).map((c) => (
                      <tr key={c.id} className="hover:bg-muted/30">
                        <td className="py-3 font-medium text-foreground">{c.nome_completo}</td>
                        <td className="py-3 font-mono text-primary font-bold">{c.usuario}</td>
                        <td className="py-3 font-mono text-xs">
                          {(Array.isArray(c.terminals) ? c.terminals[0] : c.terminals)
                            ? `POS — ${Array.isArray(c.terminals) ? c.terminals[0]?.code : (c.terminals as { code?: string } | null)?.code}`
                            : "Livre"}
                        </td>
                        <td className="py-3 text-center">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded-full text-[10px] font-bold border",
                              c.status === "ATIVO"
                                ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                                : "bg-rose-500/10 text-rose-500 border-rose-500/20",
                            )}
                          >
                            {c.status}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            className={cn(
                              "h-7 px-2 text-xs font-medium gap-1",
                              c.status === "ATIVO"
                                ? "text-rose-500 hover:bg-rose-500/10"
                                : "text-emerald-500 hover:bg-emerald-500/10",
                            )}
                            disabled={toggleCambistaStatus.isPending}
                            onClick={() =>
                              toggleCambistaStatus.mutate({ cId: c.id, currentStatus: c.status })
                            }
                          >
                            {c.status === "ATIVO" ? (
                              <>
                                <ToggleLeft className="size-4" /> Bloquear
                              </>
                            ) : (
                              <>
                                <ToggleRight className="size-4" /> Ativar
                              </>
                            )}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            {/* CARD 4: AUDITORIA HISTÓRICA E DIÁRIO DE CAIXA CONGELADO */}
            <div className="panel space-y-4 p-5 border border-amber-500/20 bg-amber-500/5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 border-amber-500/10">
                <h3 className="text-sm font-bold flex items-center gap-2 text-amber-700">
                  <Calendar className="size-4" /> Livro Caixa Retroativo (Saldos Históricos
                  Congelados)
                </h3>
                <div className="flex items-center gap-2">
                  <Label
                    htmlFor="dateLedger"
                    className="text-xs shrink-0 text-muted-foreground font-semibold"
                  >
                    Data Base:
                  </Label>
                  <Input
                    id="dateLedger"
                    type="date"
                    className="h-8 text-xs font-mono max-w-[9.5rem] bg-background"
                    value={dataFiltro}
                    onChange={(e) => setDataFiltro(e.target.value)}
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-muted-foreground uppercase tracking-wider border-b border-border">
                    <tr>
                      <th className="py-2">Operador / Terminal</th>
                      <th className="py-2 text-right">Vendas Brutas</th>
                      <th className="py-2 text-right">Comissão Retida</th>
                      <th className="py-2 text-right">Prêmios Pagos</th>
                      <th className="py-2 text-right font-bold text-amber-700">Balanço Final</th>
                      <th className="py-2 text-center">Assinatura</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60 font-mono">
                    {(ledgerReport.data ?? []).map((l) => {
                      const finalBalance = Number(l.saldo_congelado_banca || 0);
                      const operadorNome =
                        (Array.isArray(l.banca_cambistas)
                          ? l.banca_cambistas[0]?.nome_completo
                          : (l.banca_cambistas as { nome_completo?: string } | null)
                              ?.nome_completo) || "Operador Desconectado";
                      return (
                        <tr key={l.id} className="hover:bg-muted/20">
                          <td className="py-3 font-sans">
                            <span className="font-bold text-foreground">{operadorNome}</span>
                            <span className="text-[10px] block text-muted-foreground">
                              POS: {l.terminal_codigo}
                            </span>
                          </td>
                          <td className="py-3 text-right text-foreground">
                            {brl(l.vendas_brutas)}
                          </td>
                          <td className="py-3 text-right text-amber-600">
                            -{brl(l.comissoes_retidas)}
                          </td>
                          <td className="py-3 text-right text-rose-500">-{brl(l.premios_pagos)}</td>
                          <td
                            className={cn(
                              "py-3 text-right font-bold",
                              finalBalance >= 0 ? "text-emerald-600" : "text-rose-600",
                            )}
                          >
                            {brl(finalBalance)}
                          </td>
                          <td className="py-3 text-center">
                            <span
                              className="bg-zinc-500/10 text-muted-foreground px-2 py-0.5 rounded text-[9px] block max-w-[6rem] mx-auto truncate"
                              title={l.snapshot_hash}
                            >
                              {l.snapshot_hash?.substring(0, 8)}...
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {(ledgerReport.data ?? []).length === 0 && (
                      <tr>
                        <td
                          colSpan={6}
                          className="text-center py-6 text-muted-foreground italic font-sans"
                        >
                          Nenhum caixa congelado ou fechado para a data selecionada.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* PRÉ-VISUALIZAÇÃO DA BOBINA TÉRMICA DE AMOSTRA */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Printer className="size-4" /> Pré-visualização DEMO da Bobina Térmica (amostra, sem
              impressão)
            </h3>
            <div className="bg-white text-black p-4 rounded-md shadow-inner border border-gray-200 min-h-[300px]">
              {layout ? (
                <ReceiptPreview layout={layout} />
              ) : (
                <p className="text-xs text-gray-400 text-center pt-20">
                  Carregando layout do driver...
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default SettingsPage;
