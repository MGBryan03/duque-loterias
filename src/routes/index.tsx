import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { requireStaff } from "@/lib/require-staff";
import { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Cpu,
  Trophy,
  Ticket as TicketIcon,
  Wallet,
  Coins,
  ShieldCheck,
  Smartphone,
  PlusCircle,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { brl, dt, friendlyError } from "@/lib/format";
import { cn } from "@/lib/utils";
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

export const Route = createFileRoute("/")({
  beforeLoad: requireStaff,
  head: () => ({
    meta: [
      { title: "Painel Central — Duque Loterias" },
      {
        name: "description",
        content: "Consolidação financeira global da banca e provisão de hardware POS.",
      },
    ],
  }),
  component: DashboardPage,
});

function Stat({
  label,
  value,
  hint,
  Icon,
  variant = "default",
}: {
  label: string;
  value: string;
  hint: string;
  Icon: React.ComponentType<{ className?: string }>;
  variant?: "default" | "success" | "danger";
}) {
  return (
    <div
      className={cn(
        "panel p-4 border transition-all duration-200 hover:shadow-md",
        variant === "success"
          ? "border-emerald-500/20 bg-emerald-500/5"
          : variant === "danger"
            ? "border-rose-500/20 bg-rose-500/5"
            : "border-border",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p
          className={cn(
            "text-xs uppercase tracking-wider font-bold",
            variant === "success"
              ? "text-emerald-500"
              : variant === "danger"
                ? "text-rose-500"
                : "text-muted-foreground",
          )}
        >
          {label}
        </p>
        <Icon
          className={cn(
            "size-4 shrink-0",
            variant === "success"
              ? "text-emerald-500"
              : variant === "danger"
                ? "text-rose-500"
                : "text-muted-foreground",
          )}
          aria-hidden
        />
      </div>
      <p className="stat-value mt-2 text-2xl font-bold text-foreground tracking-tight">{value}</p>
      <p className="mt-1 truncate text-[10px] text-muted-foreground font-medium">{hint}</p>
    </div>
  );
}
function DashboardPage() {
  const { isStaff } = useAuth();
  const qc = useQueryClient();

  const [posCode, setPosCode] = useState("");
  const [posSerial, setPosSerial] = useState("");
  const [posKey, setPosKey] = useState("");
  const [posModel, setPosModel] = useState("GENERIC_POS");
  const [posSdk, setPosSdk] = useState("ESC_POS_GENERICO");

  const dashboard = useQuery({
    queryKey: ["admin-dashboard-metrics-real"],
    enabled: isStaff,
    refetchInterval: 10000,
    queryFn: async () => {
      // 🕒 AJUSTE DE FUSO: Define o início do dia atual (00:00:00) no horário oficial de Brasília
      const dataHojeLocal = new Date();
      dataHojeLocal.setHours(0, 0, 0, 0);
      const isoInicioDia = dataHojeLocal.toISOString();

      const [terminals, draws, tickets, lastDraw] = await Promise.all([
        supabase.from("terminals").select("*").order("code"),
        supabase.from("draws").select("id, status"),
        // Busca os bilhetes emitidos a partir do início do dia de hoje de forma contábil indestrutível
        supabase
          .from("tickets")
          .select("amount, commission_amount, net_amount, prize_won, created_at")
          .gte("created_at", isoInicioDia),
        supabase
          .from("draws")
          .select("code, drawn_at, result, status")
          .eq("status", "DRAWN")
          .order("drawn_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      const t = terminals.data ?? [];
      const d = draws.data ?? [];
      const ticketsHoje = tickets.data ?? [];

      const volumeBruto = ticketsHoje.reduce((s, x) => s + Number(x.amount || 0), 0);
      const totalComissoes = ticketsHoje.reduce((s, x) => s + Number(x.commission_amount || 0), 0);

      // 📊 CORREÇÃO DE PREMIAÇÃO: Calcula os prêmios pagos estritamente vinculados às pules de hoje
      const premiosPagos = ticketsHoje.reduce((s, x) => s + Number(x.prize_won || 0), 0);
      const volumeLiquidoBanca = ticketsHoje.reduce((s, x) => s + Number(x.net_amount || 0), 0);
      const lucroRealBanca = volumeLiquidoBanca - premiosPagos;

      return {
        terminalsTotal: t.length,
        online: t.filter((x) => x.status === "ONLINE").length,
        terminalsList: t,
        drawsOpen: d.filter((x) => x.status === "OPEN").length,
        drawsClosed: d.filter((x) => ["CLOSED", "CLOSING", "DRAWN"].includes(x.status)).length,
        ticketCount: ticketsHoje.length,

        volume: volumeBruto,
        commissions: totalComissoes,
        prizesPaid: premiosPagos,
        netVolume: volumeLiquidoBanca,
        profit: lucroRealBanca,

        lastDraw: lastDraw.data,
      };
    },
  });

  const provisionTerminal = useMutation({
    mutationFn: async () => {
      if (!posCode || !posSerial || !posKey)
        throw new Error("Preencha Código, Serial e Chave de Ativação");
      const { error } = await supabase.from("terminals").insert({
        code: posCode.toUpperCase().trim(),
        serial_number: posSerial.trim(),
        activation_key: posKey.trim(),
        sdk_code: posSdk,
        model_name: posModel === "GENERIC_POS" ? "Genérico White-Label (ESC/POS)" : posModel,
        status: "OFFLINE",
        hardware_status: "AGUARDANDO_ATIVACAO",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Terminal universal provisionado com sucesso!");
      setPosCode("");
      setPosSerial("");
      setPosKey("");
      qc.invalidateQueries({ queryKey: ["admin-dashboard-metrics-real"] });
    },
    onError: (e: Error) => toast.error(friendlyError(e.message)),
  });

  const { data, isLoading } = dashboard;

  if (isLoading || !data) {
    return (
      <AppShell
        title="Sincronizando Faturamento..."
        subtitle="Calculando balanços e fluxos contábeis da rede de rua..."
      >
        <div className="flex items-center justify-center pt-24 text-sm text-muted-foreground italic gap-2">
          <RefreshCw className="size-4 animate-spin text-primary" />
          Consolidando gráficos de faturamento com as tabelas de apostas...
        </div>
      </AppShell>
    );
  }
  // Tratamento seguro do JSON de resultado mestre do último sorteio
  let ultimoResultadoTexto = "APURADO";
  if (data.lastDraw?.result) {
    try {
      const resObj =
        typeof data.lastDraw.result === "string"
          ? JSON.parse(data.lastDraw.result)
          : data.lastDraw.result;
      if (resObj && Array.isArray(resObj.prizes) && resObj.prizes.length > 0) {
        ultimoResultadoTexto = "1º Pr: " + String(resObj.prizes[0].milhar || "—");
      } else if (resObj && Array.isArray(resObj.numbers)) {
        ultimoResultadoTexto = resObj.numbers.join(" - ");
      }
    } catch (e) {
      ultimoResultadoTexto = "VER DETALHES";
    }
  }

  return (
    <AppShell
      title="Painel Central de Monitoramento"
      subtitle="Auditoria financeira global, acompanhamento de faturamento e provisão de hardware ao vivo."
    >
      <div className="space-y-5">
        {/* FILA DE INDICADORES DE BALANÇO DE CAIXA REAL DE HOJE */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <Stat
            label="Terminais POS"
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
            hint="Processados nas últimas 24h"
            Icon={TicketIcon}
          />
          <Stat
            label="Volume Bruto"
            value={brl(data.volume)}
            hint="Entrada bruta local"
            Icon={Wallet}
          />

          <div className="panel p-4 border border-rose-500/20 bg-rose-500/5 rounded-xl transition-all duration-200 hover:shadow-md">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs uppercase tracking-wider text-rose-500 font-bold flex items-center gap-1">
                <ArrowDownRight className="size-3.5" /> Prêmios Pagos
              </p>
              <Trophy className="size-4 shrink-0 text-rose-500" aria-hidden />
            </div>
            <p className="stat-value mt-2 text-2xl font-bold text-rose-500 tracking-tight">
              {brl(data.prizesPaid)}
            </p>
            <p className="mt-1 truncate text-[10px] text-muted-foreground font-medium">
              Saída total calculada
            </p>
          </div>

          <div
            className={cn(
              "panel p-4 border rounded-xl transition-all duration-200 hover:shadow-md",
              data.profit >= 0
                ? "border-emerald-500/20 bg-emerald-500/5"
                : "border-rose-500/20 bg-rose-500/5",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <p
                className={cn(
                  "truncate text-xs uppercase tracking-wider font-bold flex items-center gap-1",
                  data.profit >= 0 ? "text-emerald-500" : "text-rose-500",
                )}
              >
                <ArrowUpRight className="size-3.5" /> Lucro Real Líquido
              </p>
              <Coins
                className={cn(
                  "size-4 shrink-0",
                  data.profit >= 0 ? "text-emerald-500" : "text-rose-500",
                )}
                aria-hidden
              />
            </div>
            <p
              className={cn(
                "stat-value mt-2 text-2xl font-bold tracking-tight",
                data.profit >= 0 ? "text-emerald-400" : "text-rose-500",
              )}
            >
              {brl(data.profit)}
            </p>
            <p className="mt-1 truncate text-[10px] text-muted-foreground font-medium">
              Líquido de hoje sem travas
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
          <div className="space-y-5">
            {/* SEÇÃO: SERVIDOR DE ATIVAÇÃO REMOTA DE MAQUININHAS DE RUA */}
            <div className="panel space-y-5 p-5 border border-indigo-500/20 bg-indigo-500/5 rounded-xl">
              <div className="flex items-center justify-between border-b pb-2 border-indigo-500/10">
                <h3 className="text-sm font-bold flex items-center gap-2 text-indigo-600">
                  <Smartphone className="size-4" /> Servidor de Provisionamento e Conexão de
                  Hardware POS
                </h3>
              </div>

              {/* Formulário Inline de Cadastro da Máquina Físico */}
              <div className="bg-background/60 p-4 rounded-lg border border-border/80 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-600 flex items-center gap-1.5">
                  <PlusCircle className="size-3.5" /> Vincular Novo Hardware Físico ou Genérico
                  White-Label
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
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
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
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ESC_POS_GENERICO">
                          Protocolo ESC/POS Universal
                        </SelectItem>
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

              {/* Tabela de Antenas de Terminais */}
              <div className="overflow-x-auto pt-1">
                <table className="w-full text-xs text-left">
                  <thead className="text-muted-foreground uppercase tracking-wider border-b border-border">
                    <tr>
                      <th className="py-2">Código</th>
                      <th className="py-2">Modelo / Hardware</th>
                      <th className="py-2">Nº Série Físico</th>
                      <th className="py-2">Token Remoto</th>
                      <th className="py-2 text-center">Rede</th>
                      <th className="py-2 text-right">Status do Aparelho</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60 font-mono">
                    {(data.terminalsList ?? []).map((t) => (
                      <tr key={t.id} className="hover:bg-muted/30">
                        <td className="py-3 font-sans font-bold text-indigo-600">{t.code}</td>
                        <td className="py-3 font-sans text-foreground">{t.model_name}</td>
                        <td className="py-3 text-muted-foreground">
                          {t.serial_number || "— UNLINKED —"}
                        </td>
                        <td className="py-3 text-muted-foreground">{t.activation_key || "—"}</td>
                        <td className="py-3 text-center">
                          <span
                            className={cn(
                              "px-1.5 py-0.5 rounded text-[9px] font-bold border",
                              t.status === "ONLINE"
                                ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20 animate-pulse"
                                : "bg-zinc-500/10 text-zinc-500 border-zinc-500/20",
                            )}
                          >
                            {t.status}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded-full text-[10px] font-bold font-sans",
                              t.hardware_status === "ATIVADO"
                                ? "bg-emerald-500/10 text-emerald-500"
                                : t.hardware_status === "BLOQUEADO"
                                  ? "bg-rose-500/10 text-rose-500"
                                  : "bg-amber-500/10 text-amber-500",
                            )}
                          >
                            {t.hardware_status?.replace("_", " ")}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* COLUNA DIREITA — ÚLTIMO SORTEIO */}
          <div className="space-y-4">
            <div className="panel space-y-4 p-5 rounded-xl border">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" /> Último Sorteio Publicado
              </h3>
              {data.lastDraw ? (
                <div className="space-y-3">
                  <div className="rounded-lg border bg-muted/30 p-3 text-center">
                    <p className="text-xs font-bold text-muted-foreground uppercase">
                      Concurso {data.lastDraw.code}
                    </p>
                    <p className="mt-2 font-mono text-sm font-bold text-primary tracking-wide">
                      {ultimoResultadoTexto}
                    </p>
                  </div>
                  <p className="text-[10px] text-muted-foreground text-center">
                    Apurado automaticamente em:{" "}
                    {data.lastDraw.drawn_at ? dt(data.lastDraw.drawn_at) : "—"}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground italic text-center py-4">
                  Aguardando extrações...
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
