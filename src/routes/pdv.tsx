import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Printer, RotateCcw, Timer, WifiOff, Lock, User, LogOut, Keyboard, Flame, AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { StatusPill } from "@/components/StatusPill";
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
import { brl, clientRequestId, countdown, dt, friendlyError } from "@/lib/format";
import { PrinterFactory } from "@/lib/printers/printer_factory";
import type { ReceiptLayout } from "@/lib/printers/printer_service";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/pdv")({
  head: () => ({
    meta: [
      { title: "PDV — emissão de bilhetes — Sorteios Core" },
      {
        name: "description",
        content: "Ponto de venda com suporte a teclado mecânico físico: escolha concurso, monte a aposta e emita o bilhete na hora.",
      },
    ],
  }),
  component: PdvPage,
});

type TraditionalType = "GRUPO" | "DEZENA" | "CENTENA" | "MILHAR" | "MILHAR_INVERTIDA" | "CENTENA_INVERTIDA" | "DUQUE_GRUPO" | "TERNO_GRUPO" | "DUQUE_DEZENA" | "LAMBADA";

const BICHO_DICIONARIO: Record<string, { nome: string; emoji: string }> = {
  "1": { nome: "Avestruz", emoji: "🦩" }, "2": { nome: "Águia", emoji: "🦅" }, "3": { nome: "Burro", emoji: "🦏" },
  4: { nome: "Borboleta", emoji: "🦋" }, "5": { nome: "Cachorro", emoji: "🐶" }, "6": { nome: "Cabra", emoji: "🐐" },
  "7": { nome: "Carneiro", emoji: "🐑" }, "8": { nome: "Camelo", emoji: "🐪" }, "9": { nome: "Cobra", emoji: "🐍" },
  "10": { nome: "Coelho", emoji: "🐰" }, "11": { nome: "Cavalo", emoji: "🐴" }, "12": { nome: "Elefante", emoji: "🐘" },
  "13": { nome: "Galo", emoji: "🐓" }, "14": { nome: "Gato", emoji: "🐱" }, "15": { nome: "Jacaré", emoji: "🐊" },
  "16": { nome: "Leão", emoji: "🦁" }, "17": { nome: "Macaco", emoji: "🐒" }, "18": { nome: "Porco", emoji: "🐷" },
  "19": { nome: "Pavão", emoji: "🦚" }, "20": { nome: "Peru", emoji: "🦃" }, "21": { nome: "Touro", emoji: "🐂" },
  "22": { nome: "Tigre", emoji: "🐯" }, "23": { nome: "Urso", emoji: "🐻" }, "24": { nome: "Veado", emoji: "🦌" },
  "25": { nome: "Vaca", emoji: "🐄" }
};

const COTACÕES_LAMBADA_LOCAL: Record<number, { rp: number; cr: number }> = {
  10: { rp: 170, cr: 56 }, 11: { rp: 95, cr: 36 }, 12: { rp: 56, cr: 24 }, 13: { rp: 35, cr: 16 },
  14: { rp: 24, cr: 12 }, 15: { rp: 17, cr: 8.3 }, 16: { rp: 12, cr: 6 }, 17: { rp: 8.5, cr: 4.4 },
  18: { rp: 6.1, cr: 3.3 }, 19: { rp: 4.5, cr: 2.5 }, 20: { rp: 3.4, cr: 1.9 }
};

function PdvPage() {
  const qc = useQueryClient();
  const inputRef1 = useRef<HTMLInputElement>(null);
  const [now, setNow] = useState(() => Date.now());
  
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);

  // 🌍 SISTEMA NACIONAL: Estado para controlar qual Praça/Estado está selecionado
  const [estadoSelecionado, setEstadoSelecionado] = useState("SP");

  const [sessionCambista, setSessionCambista] = useState<string | null>(null);
  const [loginUser, setLoginUser] = useState("");
  const [loginPass, setLoginPass] = useState("");

  const [terminalId, setTerminalId] = useState<string>("");
  const [drawId, setDrawId] = useState<string>("");
  const [numbers, setNumbers] = useState<number[]>([]);
  const [betType, setBetType] = useState<TraditionalType>("MILHAR");
  const [numberText, setNumberText] = useState("");
  const [group, setGroup] = useState("1");
  const [position, setPosition] = useState("1");
  const [amount, setAmount] = useState("2.50");
  const [requestId, setRequestId] = useState(() => clientRequestId());
  const [receipt, setReceipt] = useState<{ layout: ReceiptLayout; qr: string } | null>(null);
  const [group2, setGroup2] = useState("2");
  const [group3, setGroup3] = useState("3");
  const [numberText2, setNumberText2] = useState("");

  const [lambadaTipo, setLambadaTipo] = useState<"RP" | "CR">("RP");
  const [lambadaGrupos, setLambadaGrupos] = useState<number>(12); 
  const [cotacaoEstimada, setCotacaoEstimada] = useState<number>(56);

  useEffect(() => {
    const dados = COTACÕES_LAMBADA_LOCAL[lambadaGrupos];
    if (dados) {
      setCotacaoEstimada(lambadaTipo === "RP" ? dados.rp : dados.cr);
    }
  }, [lambadaTipo, lambadaGrupos]);

  const terminals = useQuery({
    queryKey: ["pdv-terminals"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("terminals")
        .select("id,code,name,status,sdk_code,retailer_id, retailers(name)")
        .order("code");
      if (error) throw error;
      return data;
    },
  });

  // 🎰 FILTRO REVISADO: Agora puxa apenas os concursos vinculados ao estado clicado!
  const draws = useQuery({
    queryKey: ["pdv-draws", estadoSelecionado],
    refetchInterval: 20000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("draws")
        .select("*, lottery_types(*)")
        .eq("status", "OPEN")
        .eq("lottery_types.state_uf", estadoSelecionado)
        .order("close_at");
      if (error) throw error;
      return (data ?? []).filter(d => d.lottery_types !== null);
    },
  });

  // Limpa o concurso anterior ao mudar de estado para não travar o formulário
  useEffect(() => {
    setDrawId("");
  }, [estadoSelecionado]);

  useEffect(() => {
    if (!terminalId && terminals.data?.length) setTerminalId(terminals.data[0]!.id);
  }, [terminals.data, terminalId]);

  useEffect(() => {
    if (!drawId && draws.data?.length) setDrawId(draws.data[0]!.id);
  }, [draws.data, drawId]);
  const terminal = terminals.data?.find((t) => t.id === terminalId);
  const draw = draws.data?.find((d) => d.id === drawId);
  const lottery = draw?.lottery_types as any;
  const cfg = (lottery?.config ?? {}) as any;

  const closingIn = countdown(draw?.close_at, now);
  const closed = draw ? new Date(draw.close_at).getTime() <= now : false;

  useEffect(() => {
    setNumbers([]);
    setNumberText("");
    setNumberText2("");
  }, [drawId]);

  const isTraditionalBicho = useMemo(() => {
    return draw?.game_type === "BICHO" || lottery?.code === "BICHO";
  }, [draw, lottery]);

  const betData = useMemo(() => {
    if (!lottery) return null;

    if (betType === "LAMBADA") {
      const modFinal = `LAMBADA_${lambadaTipo}`;
      const identificadorPalpite = `${lambadaGrupos}GRUPOS`;
      return {
        game: lottery.code,
        type: modFinal,
        number: identificadorPalpite,
        cotacao: cotacaoEstimada,
        grupos: lambadaGrupos
      };
    }

    if (lottery.engine === "NUMERIC_SELECT" && !isTraditionalBicho)
      return { game: lottery.code, numbers: [...numbers].sort((a, b) => a - b) };
      
    if (betType === "DUQUE_GRUPO" || betType === "TERNO_GRUPO") {
      const gruposSelected = [Number(group), Number(group2)];
      if (betType === "TERNO_GRUPO") gruposSelected.push(Number(group3));
      return { game: lottery.code, type: betType, groups: gruposSelected.sort((a, b) => a - b), position: position === "2-5" ? "2-5" : Number(position) };
    }

    if (betType === "DUQUE_DEZENA") {
      return { game: lottery.code, type: "DUQUE_DEZENA", numbers: [numberText, numberText2].sort(), position: position === "2-5" ? "2-5" : Number(position) };
    }

    if (betType === "GRUPO")
      return { game: lottery.code, type: "GRUPO", group: Number(group), position: position === "2-5" ? "2-5" : Number(position) };

    return { game: lottery.code, type: betType, number: numberText, position: position === "2-5" ? "2-5" : Number(position) };
  }, [lottery, numbers, betType, group, group2, group3, numberText, numberText2, position, isTraditionalBicho, lambadaTipo, lambadaGrupos, cotacaoEstimada]);

  const betSummary = useMemo(() => {
    if (!betData) return [];

    if (betType === "LAMBADA") {
      return [
        `🔥 LAMBADA - ${lambadaTipo === "RP" ? "REPETIU PERDEU" : "COM REPETIÇÃO"}`,
        `Grade: ${lambadaGrupos} Grupos Selecionados`,
        `Cotação: ${cotacaoEstimada}x por R$ 1,00`
      ];
    }

    if ("numbers" in betData) return [(betData.numbers as number[]).map((n) => String(n).padStart(2, "0")).join(" - ")];
    
    if (betData.type === "DUQUE_GRUPO" || betData.type === "TERNO_GRUPO") {
      const lista = (betData.groups as number[]).map(g => `G-${String(g).padStart(2, "0")}`).join(" x ");
      return [`${betData.type.replace("_", " ")}`, lista, `Prêmio: ${betData.position}`];
    }

    if (betData.type === "DUQUE_DEZENA") {
      const lista = (betData.numbers as string[]).map(n => String(n).padStart(2, "0")).join(" x ");
      return ["DUQUE DE DEZENA", lista, `Prêmio: ${betData.position}`];
    }

    if (betData.type === "GRUPO") return [`GRUPO ${String(betData.group).padStart(2, "0")}`, `Prêmio: ${betData.position}`];
    return [`${betData.type.replace("_", " ")} ${betData.number}`, `Prêmio: ${betData.position}`];
  }, [betData, betType, lambadaTipo, lambadaGrupos, cotacaoEstimada]);

  const emit = useMutation({
    mutationFn: async () => {
      if (!draw || !terminal || !betData || !sessionCambista) throw new Error("Selecione terminal e concurso");
      
      const { data, error } = await supabase.rpc("create_ticket_v2", {
        amount: Number(amount),
        bet_data: betData,
        cambista_usuario: sessionCambista,
        client_request_id: requestId,
        draw_id: draw.id,
        terminal_id: terminal.id
      });
      if (error) throw error;
      return data as any;
    },
    onSuccess: async (ticket) => {
      const printer = PrinterFactory.create(terminal?.sdk_code);
      await printer.initialize();
      const layout = await printer.printTicket({
        ticketNumber: ticket.ticket_number,
        verificationCode: ticket.verification_code,
        securityHash: ticket.security_hash,
        drawCode: draw!.code,
        lotteryName: lottery!.name,
        betSummary,
        amount: Number(ticket.amount),
        issuedAt: dt(ticket.issued_at),
        retailerName: `Cambista: ${sessionCambista}`,
        terminalCode: terminal?.code ?? "—",
        drawAt: dt(draw!.draw_at),
      });
      setReceipt({ layout, qr: `${window.location.origin}/verify?c=${ticket.verification_code}` });
      toast.success(`Bilhete ${ticket.ticket_number} emitido com sucesso!`);
      setRequestId(clientRequestId());
      setTimeout(() => inputRef1.current?.focus(), 50);
    },
    onError: (e: Error) => toast.error(friendlyError(e.message)),
  });

  const loginCambistaMutation = useMutation({
    mutationFn: async () => {
      if (!loginUser || !loginPass) throw new Error("Preencha usuário e senha");
      const { data, error } = await supabase
        .from("banca_cambistas")
        .select("usuario, nome_completo, status")
        .eq("usuario", loginUser)
        .eq("senha_texto", loginPass)
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error("Usuário ou senha incorretos");
      if (data.status === "BLOQUEADO") throw new Error("Cambista bloqueado");
      return data;
    },
    onSuccess: (data) => {
      setSessionCambista(data.usuario);
      toast.success(`Sessão iniciada: ${data.nome_completo}`);
      setTimeout(() => inputRef1.current?.focus(), 100);
    },
    onError: (e: Error) => toast.error(friendlyError(e.message)),
  });

  function reset() {
    setNumbers([]);
    setNumberText("");
    setNumberText2("");
    setReceipt(null);
    setRequestId(clientRequestId());
    setTimeout(() => inputRef1.current?.focus(), 50);
  }

  useEffect(() => {
    if (!sessionCambista) return;
    
    const handleKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.id === "amt" && e.key !== "Enter") return;
      if (document.activeElement?.tagName === "INPUT" && 
          document.activeElement?.id !== "num" && 
          document.activeElement?.id !== "num1" && 
          document.activeElement?.id !== "num2" && 
          e.key !== "Enter" && e.key !== "Escape") return;

      if (e.key === "Enter") {
        e.preventDefault();
        const disabledButton = closed || emit.isPending || 
          (isTraditionalBicho && betType !== "GRUPO" && betType !== "DUQUE_GRUPO" && betType !== "TERNO_GRUPO" && betType !== "DUQUE_DEZENA" && betType !== "LAMBADA" && !numberText) || 
          (betType === "DUQUE_DEZENA" && (!numberText || !numberText2));
        if (!disabledButton) {
          emit.mutate();
        }
      }
      if (e.key === "Escape") {
        e.preventDefault();
        reset();
        toast.info("Operação limpa");
      }
      
      if (e.key === "F1") { e.preventDefault(); setBetType("MILHAR"); toast.info("Modalidade: MILHAR"); }
      if (e.key === "F2") { e.preventDefault(); setBetType("CENTENA"); toast.info("Modalidade: CENTENA"); }
      if (e.key === "F3") { e.preventDefault(); setBetType("DEZENA"); toast.info("Modalidade: DEZENA"); }
      if (e.key === "F4") { e.preventDefault(); setBetType("GRUPO"); toast.info("Modalidade: GRUPO"); }
      if (e.key === "F5") { e.preventDefault(); setBetType("MILHAR_INVERTIDA"); toast.info("Modalidade: MILHAR INVERTIDA"); }
      if (e.key === "F6") { e.preventDefault(); setBetType("CENTENA_INVERTIDA"); toast.info("Modalidade: CENTENA INVERTIDA"); }
      if (e.key === "F7") { e.preventDefault(); setBetType("DUQUE_GRUPO"); toast.info("Modalidade: DUQUE GRUPO"); }
      if (e.key === "F8") { e.preventDefault(); setBetType("TERNO_GRUPO"); toast.info("Modalidade: TERNO GRUPO"); }
      if (e.key === "F9") { e.preventDefault(); setBetType("DUQUE_DEZENA"); toast.info("Modalidade: DUQUE DEZENA"); }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sessionCambista, emit, draw, terminal, betData, amount, requestId, numberText, numberText2, betType, closed, isTraditionalBicho]);

  const currentTypeCfg = cfg.types?.[betType] ?? {};
  const maxDigits = currentTypeCfg.digits ?? (betType === "MILHAR" ? 4 : betType === "CENTENA" ? 3 : 2);
  return (
    <AppShell
      title="PDV — emissão de bilhetes"
      subtitle={sessionCambista ? `Operador Ativo: ${sessionCambista}` : "Aguardando identificação do operador"}
      actions={
        sessionCambista ? (
          <div className="flex items-center gap-3">
            <Button
              variant="destructive"
              size="sm"
              className="gap-1.5 h-8 text-xs font-medium"
              onClick={() => {
                setSessionCambista(null);
                setLoginUser("");
                setLoginPass("");
                reset();
              }}
            >
              <LogOut className="size-3.5" /> Encerrar Turno
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5 h-8 text-xs font-medium" onClick={reset}>
              <RotateCcw className="size-3.5" /> Nova operação
            </Button>
          </div>
        ) : null
      }
    >
      {!sessionCambista ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
          <div className="panel max-w-sm w-full space-y-4 p-6 bg-card border rounded-xl shadow-xl">
            <div className="flex flex-col items-center text-center space-y-2">
              <div className="p-3 bg-primary/10 rounded-full text-primary">
                <Lock className="size-6" />
              </div>
              <h2 className="text-lg font-bold tracking-tight">Sessão do Operador Bloqueada</h2>
              <p className="text-xs text-muted-foreground px-2">
                Insira o seu usuário e a senha da máquina cadastrada para liberar o teclado do terminal POS.
              </p>
            </div>

            <div className="space-y-3 pt-2">
              <div className="space-y-1.5">
                <Label htmlFor="loginUser" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Usuário</Label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
                  <Input
                    id="loginUser"
                    placeholder="Ex: cambista01"
                    className="pl-9 font-mono"
                    value={loginUser}
                    onChange={(e) => setLoginUser(e.target.value.toLowerCase().replace(/\s/g, ""))}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="loginPass" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Senha de Acesso</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
                  <Input
                    id="loginPass"
                    type="password"
                    inputMode="numeric"
                    placeholder="••••"
                    className="pl-9 font-mono tracking-widest"
                    maxLength={6}
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value.replace(/\D/g, ""))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && loginUser && loginPass) loginCambistaMutation.mutate();
                    }}
                  />
                </div>
              </div>
            </div>

            <Button
              className="w-full font-bold pt-2.5"
              disabled={loginCambistaMutation.isPending || !loginUser || !loginPass}
              onClick={() => loginCambistaMutation.mutate()}
            >
              {loginCambistaMutation.isPending ? "Autenticando..." : "Abrir Turno / POS"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="space-y-4">
            
            {/* 🌍 NOVO CARD ADICIONADO: ABAS DOS ESTADOS/PRAÇAS DISPONÍVEIS */}
            <div className="panel p-4 bg-muted/40 border border-border/80 rounded-xl space-y-2">
              <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
                Selecionar Praça / Estado de Cobertura
              </Label>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { id: "SP", label: "São Paulo", icon: "🏙️" },
                  { id: "RJ", label: "Rio Janeiro", icon: "🏖️" },
                  { id: "GO", label: "Goiás", icon: "🌾" },
                  { id: "FD", label: "Federal", icon: "🏛️" }
                ].map((est) => (
                  <Button
                    key={est.id}
                    type="button"
                    size="sm"
                    variant={estadoSelecionado === est.id ? "default" : "outline"}
                    className={cn(
                      "h-10 text-xs font-bold gap-1.5 transition-all uppercase tracking-wide",
                      estadoSelecionado === est.id ? "bg-primary text-primary-foreground shadow-md scale-[1.02]" : "bg-background"
                    )}
                    onClick={() => setEstadoSelecionado(est.id)}
                  >
                    <span>{est.icon}</span>
                    <span>{est.id}</span>
                  </Button>
                ))}
              </div>
            </div>

            <div className="panel space-y-4 p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Terminal</Label>
                  <Select value={terminalId} onValueChange={setTerminalId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o terminal" />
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
                <div className="space-y-1.5">
                  <Label>Concurso ({estadoSelecionado})</Label>
                  <Select value={drawId} onValueChange={setDrawId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o concurso" />
                    </SelectTrigger>
                    <SelectContent>
                      {(draws.data ?? []).map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {lottery && !lottery.legally_authorized ? (
                <p className="rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
                  Esta modalidade não está habilitada para a jurisdição atual. O servidor recusará a
                  emissão até que a autorização seja registrada.
                </p>
              ) : null}
            </div>
            {/* MENUS OPERACIONAIS TRADICIONAIS DO JOGO DO BICHO */}
            {lottery && (lottery.engine === "TRADITIONAL" || isTraditionalBicho) ? (
              <div className="panel space-y-4 p-5">
                <div className="flex items-center justify-between border-b pb-1.5">
                  <h2 className="text-sm font-semibold flex items-center gap-1.5">
                    <Keyboard className="size-4 text-primary" /> {lottery.name}
                  </h2>
                  <span className="text-[10px] bg-muted px-2 py-0.5 rounded text-muted-foreground font-mono">
                    [F1-F9] Troca Tipo · [ESC] Limpa · [ENTER] Emite
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {["MILHAR", "CENTENA", "DEZENA", "GRUPO", "MILHAR_INVERTIDA", "CENTENA_INVERTIDA", "DUQUE_GRUPO", "TERNO_GRUPO", "DUQUE_DEZENA"].map((t, idx) => (
                    <Button
                      key={t}
                      type="button"
                      size="sm"
                      variant={betType === t ? "default" : "outline"}
                      className="text-xs h-8"
                      onClick={() => {
                        setBetType(t as TraditionalType);
                        setNumberText("");
                        setNumberText2("");
                        setTimeout(() => inputRef1.current?.focus(), 50);
                      }}
                    >
                      {t} <span className="text-[9px] text-muted-foreground ml-1">F{idx + 1}</span>
                    </Button>
                  ))}
                  
                  <Button
                    type="button"
                    size="sm"
                    variant={betType === "LAMBADA" ? "default" : "outline"}
                    className={cn(
                      "text-xs h-8 font-bold border-amber-500/25",
                      betType === "LAMBADA" ? "bg-amber-600 text-white hover:bg-amber-700" : "text-amber-500 hover:bg-amber-500/10"
                    )}
                    onClick={() => {
                      setBetType("LAMBADA");
                      setNumberText("");
                      setNumberText2("");
                    }}
                  >
                    <Flame className="size-3.5 mr-1 text-amber-300 animate-pulse" /> LAMBADA
                  </Button>
                </div>
                <div className="flex flex-col gap-4 border-t pt-4">
                  <div className="w-full">
                    {betType === "LAMBADA" ? (
                      <div className="grid gap-4 sm:grid-cols-2 bg-amber-500/5 border border-amber-500/10 p-4 rounded-xl animate-in fade-in duration-150">
                        <div className="space-y-2">
                          <Label className="text-xs font-bold text-amber-600 uppercase tracking-wider">Regra de Validação</Label>
                          <div className="grid grid-cols-2 gap-2">
                            <Button 
                              size="sm" 
                              type="button" 
                              variant={lambadaTipo === "RP" ? "default" : "outline"}
                              className={cn("h-9 font-bold text-xs", lambadaTipo === "RP" ? "bg-amber-600 text-white" : "")}
                              onClick={() => setLambadaTipo("RP")}
                            >
                              ❌ Repetiu Perdeu (RP)
                            </Button>
                            <Button 
                              size="sm" 
                              type="button" 
                              variant={lambadaTipo === "CR" ? "default" : "outline"}
                              className={cn("h-9 font-bold text-xs", lambadaTipo === "CR" ? "bg-amber-600 text-white" : "")}
                              onClick={() => setLambadaTipo("CR")}
                            >
                              🔄 Com Repetição (CR)
                            </Button>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label className="text-xs font-bold text-amber-600 uppercase tracking-wider">Quantidade de Grupos (Nº Gr)</Label>
                          <select
                            value={lambadaGrupos}
                            onChange={(e) => setLambadaGrupos(Number(e.target.value))}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-1 text-sm font-mono font-bold shadow-sm text-foreground"
                          >
                            {Object.keys(COTACÕES_LAMBADA_LOCAL).map((g) => (
                              <option key={g} value={g}>{g} Grupos Selecionados</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ) : betType === "GRUPO" || betType === "DUQUE_GRUPO" || betType === "TERNO_GRUPO" ? (
                      <div className="flex flex-wrap gap-3 w-full">
                        <div className="space-y-1.5 flex-1 min-w-[150px]">
                          <Label htmlFor="grp">Grupo 1 / Animal</Label>
                          <Select value={group} onValueChange={setGroup}>
                            <SelectTrigger id="grp"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {Object.entries(BICHO_DICIONARIO).map(([num, b]) => (
                                <SelectItem key={num} value={num}>
                                  {num.padStart(2, "0")} — {b.emoji} {b.nome}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {(betType === "DUQUE_GRUPO" || betType === "TERNO_GRUPO") && (
                          <div className="space-y-1.5 flex-1 min-w-[150px]">
                            <Label htmlFor="grp2">Grupo 2 / Animal</Label>
                            <Select value={group2} onValueChange={setGroup2}>
                              <SelectTrigger id="grp2"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {Object.entries(BICHO_DICIONARIO).map(([num, b]) => (
                                  <SelectItem key={num} value={num}>
                                    {num.padStart(2, "0")} — {b.emoji} {b.nome}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}

                        {betType === "TERNO_GRUPO" && (
                          <div className="space-y-1.5 flex-1 min-w-[150px]">
                            <Label htmlFor="grp3">Grupo 3 / Animal</Label>
                            <Select value={group3} onValueChange={setGroup3}>
                              <SelectTrigger id="grp3"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {Object.entries(BICHO_DICIONARIO).map(([num, b]) => (
                                  <SelectItem key={num} value={num}>
                                    {num.padStart(2, "0")} — {b.emoji} {b.nome}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </div>
                    ) : betType === "DUQUE_DEZENA" ? (
                      <div className="flex gap-3 w-full">
                        <div className="space-y-1.5 flex-1">
                          <Label htmlFor="num1">1ª Dezena</Label>
                          <Input
                            id="num1"
                            ref={inputRef1}
                            inputMode="numeric"
                            className="font-mono text-center text-lg h-10 font-bold bg-background text-foreground"
                            maxLength={2}
                            value={numberText}
                            onChange={(e) => setNumberText(e.target.value.replace(/\D/g, ""))}
                            autoFocus
                          />
                        </div>
                        <div className="space-y-1.5 flex-1">
                          <Label htmlFor="num2">2ª Dezena</Label>
                          <Input
                            id="num2"
                            inputMode="numeric"
                            className="font-mono text-center text-lg h-10 font-bold bg-background text-foreground"
                            maxLength={2}
                            value={numberText2}
                            onChange={(e) => setNumberText2(e.target.value.replace(/\D/g, ""))}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5 w-full">
                        <Label htmlFor="num">Número ({maxDigits} dígitos)</Label>
                        <Input
                          id="num"
                          ref={inputRef1}
                          inputMode="numeric"
                          className="font-mono text-lg tracking-[0.4em] h-10 font-bold text-center bg-background text-foreground"
                          maxLength={maxDigits}
                          value={numberText}
                          onChange={(e) => setNumberText(e.target.value.replace(/\D/g, ""))}
                          autoFocus
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 w-full border-t pt-3">
                    <Label htmlFor="pos">Prêmio / posição</Label>
                    <Select value={position} onValueChange={setPosition}>
                      <SelectTrigger id="pos"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">1º Prêmio (Cabeça)</SelectItem>
                        <SelectItem value="5">1º ao 5º (Cercado)</SelectItem>
                        <SelectItem value="7">1º ao 7º (Sinaleira / Salvação)</SelectItem>
                        <SelectItem value="2-5">2º ao 5º Prêmio</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            ) : null}
            
            {/* RESOLVE ENGINES NUMÉRICAS ADICIONAIS SE EXISTIREM */}
            {lottery && lottery.engine === "NUMERIC_SELECT" && !isTraditionalBicho ? (
              <div className="panel p-5">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                  <h2 className="truncate text-sm font-semibold">{lottery.name} — escolha {cfg.select} dezenas</h2>
                  <span className="shrink-0 font-mono text-sm text-primary">{numbers.length}/{cfg.select}</span>
                </div>
                <div className="mt-4 grid grid-cols-6 gap-1.5 sm:grid-cols-10">
                  {Array.from({ length: (cfg.max ?? 50) - (cfg.min ?? 1) + 1 }, (_, i) => (cfg.min ?? 1) + i).map((n) => {
                    const on = numbers.includes(n);
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setNumbers((prev) => prev.includes(n) ? prev.filter((x) => x !== n) : prev.length >= (cfg.select ?? 5) ? prev : [...prev, n])}
                        className={cn("aspect-square rounded-md border text-xs font-semibold tabular-nums transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-secondary text-secondary-foreground hover:border-primary/50")}
                      >
                        {String(n).padStart(2, "0")}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
          {/* DIREITA — RESUMO DA APOSTA, TIMER REGRESSIVO E EMISSÃO DE BILHETE */}
          <div className="space-y-4">
            <div className="panel space-y-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Resumo do Palpite</h2>
                {draw ? <StatusPill status={draw.status} /> : null}
              </div>

              {draw ? (
                <div className="rounded-lg border border-border bg-muted/40 p-3">
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Timer className="size-3.5" aria-hidden /> Apostas encerram em
                  </p>
                  <p
                    className={cn(
                      "stat-value mt-1 font-mono text-2xl font-semibold",
                      closed ? "text-destructive" : "text-primary",
                    )}
                  >
                    {closingIn}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Sorteio em {dt(draw.draw_at)}
                  </p>
                </div>
              ) : null}

              <div className="space-y-1 text-sm border-b pb-2">
                {betSummary.map((b, i) => (
                  <p key={i} className="font-mono text-primary font-bold">
                    {b || "—"}
                  </p>
                ))}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="amt">Valor da aposta (R$)</Label>
                <Input
                  id="amt"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(",", "."))}
                  disabled={closed}
                  className="font-mono font-bold text-center text-lg h-9 bg-background text-foreground"
                />
                {lottery ? (
                  <p className="text-[11px] text-muted-foreground">
                    Limites: {brl(lottery.min_amount)} a {brl(lottery.max_amount)}
                  </p>
                ) : null}
              </div>

              <div className="rounded-md border border-border p-3">
                <p className="text-xs text-muted-foreground">Total Líquido</p>
                <p className="stat-value text-xl font-bold text-emerald-600">{brl(Number(amount) || 0)}</p>
              </div>

              <Button
                className="w-full gap-2 font-bold uppercase tracking-wider text-xs h-11 bg-emerald-600 hover:bg-emerald-700 text-white"
                size="lg"
                disabled={
                  closed ||
                  emit.isPending ||
                  (!isTraditionalBicho && lottery?.engine === "NUMERIC_SELECT" && numbers.length < (cfg.select ?? 5)) ||
                  (isTraditionalBicho && 
                    betType !== "GRUPO" && 
                    betType !== "DUQUE_GRUPO" && 
                    betType !== "TERNO_GRUPO" && 
                    betType !== "DUQUE_DEZENA" && 
                    betType !== "LAMBADA" && 
                    !numberText) ||
                  (betType === "DUQUE_DEZENA" && (!numberText || !numberText2))
                }
                onClick={() => emit.mutate()}
              >
                <Check className="size-4" />
                {emit.isPending ? "Processando..." : "[Enter] Confirmar e emitir"}
              </Button>

              <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                <WifiOff className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                Sem confirmação do servidor, nenhum bilhete é considerado válido. Não há emissão offline.
              </p>
              <p className="break-all font-mono text-[10px] text-muted-foreground">
                idempotência: {requestId}
              </p>
            </div>

            {receipt ? (
              <div className="panel space-y-3 p-5 bg-white border border-gray-200 shadow-md">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-black">
                  <Printer className="size-4 text-primary" aria-hidden /> Bilhete emitido
                </h2>
                <ReceiptPreview layout={receipt.layout} qrPayload={receipt.qr} />
              </div>
            ) : null}
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default PdvPage;