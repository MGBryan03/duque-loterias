import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Cpu, Trophy, Ticket as TicketIcon, Wallet, Coins, ShieldCheck, Users, Landmark, Smartphone, PlusCircle, Radio } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { brl, dt, friendlyError } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Painel Central — Sorteios Core" },
      { name: "description", content: "Consolidação financeira global da banca, provisão de hardware POS e WebSockets ao vivo." },
    ],
  }),
  component: DashboardPage,
});

function Stat({ label, value, hint, Icon }: { label: string; value: string; hint: string; Icon: any }) {
  return (
    <div className="panel p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">{label}</p>
        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </div>
      <p className="stat-value mt-2 text-2xl font-bold text-foreground">{value}</p>
      <p className="mt-1 truncate text-[10px] text-muted-foreground">{hint}</p>
    </div>
  );
}

function DashboardPage() {
  const qc = useQueryClient();

  const [posCode, setPosCode] = useState("");
  const [posSerial, setPosSerial] = useState("");
  const [posKey, setPosKey] = useState("");
  const [posModel, setPosModel] = useState("GENERIC_POS");
  const [posSdk, setPosSdk] = useState("ESC_POS_GENERICO");

  // Estado que monitora se a conexão mestre do WebSocket está ativa com a nuvem
  const [wsConnected, setWsConnected] = useState(false);

  const dashboard = useQuery({
    queryKey: ["admin-dashboard-metrics"],
    queryFn: async () => {
      const [terminals, draws, tickets, lastDraw, closureReport] = await Promise.all([
        supabase.from("terminals").select("id,code,status,sdk_code,serial_number,model_name,activation_key,hardware_status").order("code"),
        supabase.from("draws").select("id,status"),
        supabase.from("tickets").select("amount,commission_amount,net_amount,prize_won,created_at"),
        supabase
          .from("draws")
          .select("code,drawn_at,result,status")
          .eq("status", "DRAWN")
          .order("drawn_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase.from("view_cambistas_fechamento_diario").select("*")
      ]);
      
      const t = terminals.data ?? [];
      const d = draws.data ?? [];
      const k = tickets.data ?? [];
      const report = closureReport.data ?? [];
      
      const hoje = new Date().toISOString().split('T');
      const ticketsHoje = k.filter(x => x.created_at?.startsWith(hoje));

      return {
        terminalsTotal: t.length,
        online: t.filter((x) => x.status === "ONLINE").length,
        terminalsList: t,
        drawsOpen: d.filter((x) => x.status === "OPEN").length,
        drawsClosed: d.filter((x) => ["CLOSED", "CLOSING", "DRAWN"].includes(x.status)).length,
        ticketCount: ticketsHoje.length,
        
        volume: ticketsHoje.reduce((s, x) => s + Number(x.amount || 0), 0),
        commissions: ticketsHoje.reduce((s, x) => s + Number(x.commission_amount || 0), 0),
        prizesPaid: k.reduce((s, x) => s + Number(x.prize_won || 0), 0),
        netVolume: ticketsHoje.reduce((s, x) => s + Number(x.net_amount || 0), 0),
        
        lastDraw: lastDraw.data,
        cambistasReport: report
      };
    },
  });

  // 📡 ATIVAÇÃO DO CANAL WEBSOCKET UNIVERSAL (Sintonizado com Maquininhas Reais e Simuladores Lovable)
  useEffect(() => {
    // Configura o canal forçando o recebimento de Broadcast de fontes terceiras (White Label / APKs de rua)
    const channel = supabase
      .channel("live-pos-antenna-changes", {
        config: {
          broadcast: { 
            ack: false, // Não exige confirmação lenta de recebimento (Garante velocidade)
            self: true  // Permite escutar a si mesmo e a instâncias cruzadas de navegadores
          }
        }
      })
      // 1. Monitora atualizações nas antenas físicas de hardware
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "terminals" },
        (payload) => {
          qc.invalidateQueries({ queryKey: ["admin-dashboard-metrics"] });
          if (payload.eventType === "UPDATE") {
            const updatedTerminal = payload.new as any;
            if (updatedTerminal.status === "ONLINE") {
              toast.success(`Máquina ${updatedTerminal.code} conectada com sucesso!`);
            }
          }
        }
      )
      // 2. INTERCEPTADOR MESTRE DE BROADCAST DA MAQUININHA / SIMULADOR LOVABLE
      .on("broadcast", { event: "bet-placed" }, async (payload) => {
        // Puxa o payload envelopado de forma flexível (aceita o padrão bruto do simulador)
        const aposta = payload.payload || payload;
        console.log("📡 Sinal de Aposta Capturado via WebSocket:", aposta);

        // Se o pacote vier vazio ou sem os dados mínimos, ignora para não travar a tela
        if (!aposta || (!aposta.terminal_id && !aposta.maquina)) return;

        try {
          // Grava a aposta em background disparando a nossa procedure inteligente de banco de dados
          const { error } = await supabase.rpc("create_ticket_v2", {
            _draw_id: aposta.concurso_id || "a189f7dd-b7b5-4dab-b9d5-fe7511c5fe7a", // Fallback seguro
            _terminal_id: aposta.terminal_id || "46903f0b-d9b8-4nan-b8bd-33f7fafc9d64",
            _cambista_usuario: aposta.operador || aposta.retailerName || "cambista01",
            _bet_data: {
              game: "BICHO",
              type: String(aposta.modalidade || aposta.type || "milhar").toUpperCase(),
              number: String(aposta.palpite || aposta.numberText || "1234"),
              position: "1"
            },
            _amount: Number(aposta.valor || aposta.amount || 2.00),
            _client_request_id: "WS-" + Math.floor(100000 + Math.random() * 900000)
          });

          if (error) throw error;

          // Avisa o React que o caixa mudou e atualiza os 6 cards na hora sem dar F5!
          qc.invalidateQueries({ queryKey: ["admin-dashboard-metrics"] });
          toast.success(`🎰 Aposta via Maquininha Processada com Sucesso!`);
        } catch (err: any) {
          console.error("Erro interno ao processar broadcast da máquina de rua:", err);
        }
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setWsConnected(true);
        } else {
          setWsConnected(false);
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [qc]);



  // 🗑️ MUTATION PARA EXCLUIR DEFINITIVAMENTE UMA MÁQUINA POS DO SERVIDOR
  const deleteTerminal = useMutation({
    mutationFn: async (tId: string) => {
      const { error } = await supabase
        .from("terminals")
        .delete()
        .eq("id", tId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Máquina POS removida permanentemente do servidor mestre!");
      qc.invalidateQueries({ queryKey: ["admin-dashboard-metrics"] });
    },
    onError: (e: Error) => toast.error(friendlyError(e.message)),
  });

  // MUTATION PARA REGISTRAR MÁQUINAS GENÉRICAS E APONTAR DIRETRIZES DE ESC/POS
  const provisionTerminal = useMutation({
    mutationFn: async () => {
      if (!posCode || !posSerial || !posKey) throw new Error("Preencha Código, Serial e Chave de Ativação");
      const { error } = await supabase
        .from("terminals")
        .insert({
          code: posCode.toUpperCase().trim(),
          serial_number: posSerial.trim(),
          activation_key: posKey.trim(),
          sdk_code: posSdk,
          model_name: posModel === "GENERIC_POS" ? "Genérico White-Label (ESC/POS)" : posModel,
          status: "OFFLINE",
          hardware_status: "AGUARDANDO_ATIVACAO"
        });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Terminal universal provisionado! Pronto para pareamento com o APK de rua.");
      setPosCode("");
      setPosSerial("");
      setPosKey("");
      qc.invalidateQueries({ queryKey: ["admin-dashboard-metrics"] });
    },
    onError: (e: Error) => toast.error(friendlyError(e.message)),
  });

  const { data, isLoading } = dashboard;

  if (isLoading || !data) {
    return (
      <AppShell title="Carregando Painel..." subtitle="Sincronizando infraestrutura de redes POS...">
        <div className="flex items-center justify-center pt-24 text-sm text-muted-foreground italic">
          Estabelecendo canal WebSocket com as antenas de rua e terminais de hardware...
        </div>
      </AppShell>
    );
  }
  return (
    <AppShell
      title="Painel Central de Monitoramento"
      subtitle="Auditoria financeira global, acompanhamento de extrações e prestação de contas de rua ao vivo."
    >
      <div className="space-y-5">
        {/* CABEÇALHO DO STATUS DO SERVIDOR WEBSOCKET */}
        <div className="flex items-center justify-between gap-3 bg-muted/40 border border-border p-3 rounded-lg">
          <div className="flex items-center gap-2">
            <Radio className={cn("size-4 animate-pulse", wsConnected ? "text-emerald-500" : "text-rose-500")} />
            <p className="text-xs font-semibold">
              Servidor de Mensageria WebSocket (Realtime):
            </p>
          </div>
          <span className={cn(
            "text-[10px] font-bold px-2 py-0.5 rounded-full border",
            wsConnected 
              ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" 
              : "bg-rose-500/10 text-rose-500 border-rose-500/20"
          )}>
            {wsConnected ? "CONECTADO / ESCUTANDO TERMINAIS" : "DESCONECTADO"}
          </span>
        </div>

        {/* FILA DE INDICADORES DE BALANÇO DE CAIXA DE HOJE */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <Stat
            label="Terminais"
            value={String(data.terminalsTotal)}
            hint={`${data.online} online · ${data.terminalsTotal - data.online} offline`}
            Icon={Cpu}
          />
          <Stat
            label="Concursos"
            value={String(data.drawsOpen)}
            hint={`${data.drawsClosed} encerrados`}
            Icon={Trophy}
          />
          <Stat
            label="Bilhetes Hoje"
            value={String(data.ticketCount)}
            hint="Emitidos na rede hoje"
            Icon={TicketIcon}
          />
          <Stat
            label="Volume Bruto"
            value={brl(data.volume)}
            hint="Entrada bruta de hoje"
            Icon={Wallet}
          />
          <div className="panel p-4 border border-rose-500/20 bg-rose-500/5">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs uppercase tracking-wider text-rose-500 font-bold">Prêmios Pagos</p>
              <Trophy className="size-4 shrink-0 text-rose-500" aria-hidden />
            </div>
            <p className="stat-value mt-2 text-2xl font-bold text-rose-500">{brl(data.prizesPaid)}</p>
            <p className="mt-1 truncate text-[10px] text-muted-foreground">Saída enviada aos terminais</p>
          </div>
          <div className="panel p-4 border border-emerald-500/20 bg-emerald-500/5">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs uppercase tracking-wider text-emerald-500 font-bold">Lucro Líquido</p>
              <Coins className="size-4 shrink-0 text-emerald-500" aria-hidden />
            </div>
            <p className="stat-value mt-2 text-2xl font-bold text-emerald-500">{brl(data.netVolume - data.prizesPaid)}</p>
            <p className="mt-1 truncate text-[10px] text-muted-foreground">Descontado taxas e prêmios</p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
          <div className="space-y-5">
            {/* TABELA: PRESTAÇÃO DE CONTAS E FECHAMENTO DE CAIXA INDIVIDUAL */}
            <div className="panel space-y-4 p-5">
              <div className="flex items-center justify-between border-b pb-2 border-border/60">
                <h3 className="text-sm font-bold flex items-center gap-2 text-foreground">
                  <Landmark className="size-4 text-emerald-500" /> Balanço Diário e Prestação de Contas (Cambistas)
                </h3>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-muted-foreground uppercase tracking-wider border-b border-border">
                    <tr>
                      <th className="py-2">Operador (Login)</th>
                      <th className="py-2 text-center">Máquina POS</th>
                      <th className="py-2 text-right">Vendas Brutas (R$)</th>
                      <th className="py-2 text-right">Comissões (R$)</th>
                      <th className="py-2 text-right">Prêmios Pagos (R$)</th>
                      <th className="py-2 text-right font-bold text-emerald-500">Saldo Líquido (R$)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60 font-mono">
                    {data.cambistasReport.map((c: any) => {
                      const devePagar = Number(c.saldo_liquido_banca || 0);
                      return (
                        <tr key={c.cambista_id} className="hover:bg-muted/30">
                          <td className="py-3 font-sans font-bold text-foreground">
                            {c.cambista_nome} <span className="text-xs text-muted-foreground font-mono font-normal">({c.cambista_login})</span>
                          </td>
                          <td className="py-3 text-center text-muted-foreground">{c.terminal_codigo}</td>
                          <td className="py-3 text-right text-foreground">{brl(c.total_vendas_bruto)}</td>
                          <td className="py-3 text-right text-amber-600">-{brl(c.total_comissoes)}</td>
                          <td className="py-3 text-right text-rose-500">-{brl(c.total_premios_pagos)}</td>
                          <td className={cn(
                            "py-3 text-right font-bold text-sm",
                            devePagar >= 0 ? "text-emerald-600" : "text-rose-600"
                          )}>
                            {brl(devePagar)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* SEÇÃO: SERVIDOR DE ATIVAÇÃO REMOTA DE MAQUININHAS DE RUA */}
            <div className="panel space-y-5 p-5 border border-indigo-500/20 bg-indigo-500/5">
              <div className="flex items-center justify-between border-b pb-2 border-indigo-500/10">
                <h3 className="text-sm font-bold flex items-center gap-2 text-indigo-600">
                  <Smartphone className="size-4" /> Servidor de Provisionamento e Conexão de Hardware POS
                </h3>
              </div>

              {/* Formulário Inline de Cadastro da Máquina Física */}
              <div className="bg-background/60 p-4 rounded-lg border border-border/80 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-600 flex items-center gap-1.5">
                  <PlusCircle className="size-3.5" /> Vincular Novo Hardware Físico ou Genérico White-Label
                </h4>
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-5 items-end">
                  <div className="space-y-1.5">
                    <Label className="text-[11px]">Cód. Identificador</Label>
                    <Input 
                      placeholder="Ex: POS-01" 
                      className="h-8 text-xs font-mono uppercase"
                      value={posCode}
                      onChange={(e) => setPosCode(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[11px]">Nº de Série da Máquina (Serial)</Label>
                    <Input 
                      placeholder="Ex: SN-827391823" 
                      className="h-8 text-xs font-mono"
                      value={posSerial}
                      onChange={(e) => setPosSerial(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[11px]">Chave de Ativação API</Label>
                    <Input 
                      placeholder="Ex: CHAVE-TOKEN-99" 
                      className="h-8 text-xs font-mono"
                      value={posKey}
                      onChange={(e) => setPosKey(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[11px]">Modelo do Hardware</Label>
                    <Select value={posModel} onValueChange={setPosModel}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="GENERIC_POS">Aparelho Genérico (ESC/POS)</SelectItem>
                        <SelectItem value="Gertec GPOS700">Gertec GPOS700 (Térmica)</SelectItem>
                        <SelectItem value="Sunmi V2">Sunmi V2 / Portable</SelectItem>
                        <SelectItem value="Sunmi T2">Sunmi T2 (Bancada)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[11px]">SDK / Protocolo Driver</Label>
                    <Select value={posSdk} onValueChange={(val) => setPosSdk(val)}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ESC_POS_GENERICO">Protocolo ESC/POS Universal</SelectItem>
                        <SelectItem value="GERTEC10">Driver Gertec SDK v1</SelectItem>
                        <SelectItem value="SUNMI20">Driver Sunmi SDK v2</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button 
                  size="sm" 
                  className="w-full h-8 text-xs font-bold gap-1.5 mt-2 bg-indigo-600 hover:bg-indigo-700 text-white"
                  disabled={provisionTerminal.isPending || !posCode || !posSerial || !posKey}
                  onClick={() => provisionTerminal.mutate()}
                >
                  Registrar e Publicar Endereço POS no Servidor
                </Button>
              </div>

              {/* Tabela de Monitoramento de Antenas de Terminais */}
              <div className="overflow-x-auto pt-1">
                <table className="w-full text-xs text-left">
                  <thead className="text-muted-foreground uppercase tracking-wider border-b border-border">
                    <tr>
                      <th className="py-2">Código</th>
                      <th className="py-2">Modelo / Hardware</th>
                      <th className="py-2">Nº Série Físico</th>
                      <th className="py-2">Token Remoto</th>
                      <th className="py-2 text-center">Rede</th>
                      <th className="py-2 text-center">Status</th>
                      <th className="py-2 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60 font-mono">
                    {(data.terminalsList ?? []).map((t: any) => (
                      <tr key={t.id} className="hover:bg-muted/30">
                        <td className="py-3 font-sans font-bold text-indigo-600">{t.code}</td>
                        <td className="py-3 font-sans text-foreground">{t.model_name}</td>
                        <td className="py-3 text-muted-foreground">{t.serial_number || "— UNLINKED —"}</td>
                        <td className="py-3 text-muted-foreground">{t.activation_key || "—"}</td>
                        <td className="py-3 text-center">
                          <span className={cn(
                            "px-1.5 py-0.5 rounded text-[9px] font-bold border",
                            t.status === "ONLINE" ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20 animate-pulse" : "bg-zinc-500/10 text-zinc-500 border-zinc-500/20"
                          )}>
                            {t.status}
                          </span>
                        </td>
                        <td className="py-3 text-center">
                          <span className={cn(
                            "px-2 py-0.5 rounded-full text-[10px] font-bold font-sans",
                            t.hardware_status === "ATIVADO" ? "bg-emerald-500/10 text-emerald-500" :
                            t.hardware_status === "BLOQUEADO" ? "bg-rose-500/10 text-rose-500" : "bg-amber-500/10 text-amber-500"
                          )}>
                            {t.hardware_status?.replace("_", " ")}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-xs font-medium text-rose-500 hover:bg-rose-500/10 px-2 font-sans"
                            disabled={deleteTerminal.isPending}
                            onClick={() => {
                              if (confirm(`Tem certeza que deseja DELETAR permanentemente a máquina ${t.code}?`)) {
                                deleteTerminal.mutate(t.id);
                              }
                            }}
                          >
                            Excluir
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* COLUNA DIREITA — ÚLTIMO CONCURSO */}
          <div className="space-y-4">
            <div className="panel space-y-4 p-5">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" /> Último Resultado Publicado
              </h3>
              {data.lastDraw ? (
                <div className="space-y-3">
                  <div className="rounded-lg border bg-muted/30 p-3 text-center">
                    <p className="text-xs font-bold text-muted-foreground uppercase">Concurso {data.lastDraw.code}</p>
                    <p className="mt-2 font-mono text-lg font-bold text-primary tracking-wide">
                      {data.lastDraw.result || "EXTRAÇÃO VAZIA"}
                    </p>
                  </div>
                  <p className="text-[10px] text-muted-foreground text-center">
                    Apurado automaticamente em: {data.lastDraw.drawn_at ? dt(data.lastDraw.drawn_at) : "—"}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground italic text-center py-4">
                  Aguardando a primeira extração do dia...
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default DashboardPage;
