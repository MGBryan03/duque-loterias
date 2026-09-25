import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Cpu, Smartphone, PlusCircle, RefreshCw, Wifi, WifiOff, CheckCircle2, ShieldAlert, KeyRound, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/terminals")({
  head: () => ({
    meta: [
      { title: "Central de Terminais e APKs — Sorteios Core" },
      { name: "description", content: "Gerenciamento e provisionamento remoto de hardware POS e APKs de rua." },
    ],
  }),
  component: TerminalsPage,
});

function TerminalsPage() {
  const qc = useQueryClient();

  // Estados locais para automação completa (Evita digitação manual complexa)
  const [posCode, setPosCode] = useState("");
  const [posModel, setPosModel] = useState("GENERIC_APK");
  const [posSdk, setPosSdk] = useState("ESC_POS_GENERICO");
  const [generatedConfig, setGeneratedConfig] = useState<any | null>(null);

  // CONSULTA REMOTA: Monitora a pulsação de sinal (Ping) de cada máquina de rua ao vivo
  const terminalsQuery = useQuery({
    queryKey: ["terminals-hardware-live"],
    refetchInterval: 5000, // Pooling a cada 5 segundos para conferência em tempo real
    queryFn: async () => {
      const { data, error } = await supabase
        .from("terminals")
        .select("*")
        .order("code");
      if (error) throw error;
      return data ?? [];
    },
  });
  // MOTOR DE PROVISIONAMENTO AUTOMÁTICO (Gera tokens e credenciais limpas na hora)
  const provisionMutation = useMutation({
    mutationFn: async () => {
      if (!posCode.trim()) throw new Error("Informe um código identificador para o terminal");
      
      const identificadorLimpo = posCode.toUpperCase().trim();
      
      // AUTO-GERAÇÃO ATÔMICA: Cria credenciais aleatórias fortes simulando chaves de pareamento POS
      const serialAutomatico = "SN-" + Math.floor(10000000 + Math.random() * 90000000);
      const chavePareamentoRapido = Math.floor(100000 + Math.random() * 900000).toString(); // Token numérico de 6 dígitos amigável para digitação em teclados de maquininhas

      const { data, error } = await supabase
        .from("terminals")
        .insert({
          code: identificadorLimpo,
          serial_number: serialAutomatico,
          activation_key: chavePareamentoRapido,
          sdk_code: posSdk,
          model_name: posModel === "GENERIC_APK" ? "APK Smartphone Android" : posModel,
          status: "OFFLINE",
          hardware_status: "AGUARDANDO_ATIVACAO",
          max_cash_limit: 1500.00
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      toast.success("Credenciais de hardware geradas e publicadas com sucesso!");
      setGeneratedConfig(data);
      setPosCode("");
      qc.invalidateQueries({ queryKey: ["terminals-hardware-live"] });
    },
    onError: (e: Error) => toast.error(friendlyError(e.message)),
  });

  return (
    <AppShell 
      title="Central de Ativação e Dispositivos POS" 
      subtitle="Provisionamento remoto instantâneo para APKs Android e terminais de bobina física de rua."
    >
      <div className="space-y-6">
        
        <div className="grid gap-4 lg:grid-cols-[1fr_24rem] items-start">
          <div className="space-y-4">
            
            {/* COMPONENTE: GERADOR INTELIGENTE DE CARGA DE PROVISIONAMENTO */}
            <div className="panel p-5 border border-indigo-500/20 bg-indigo-500/5 rounded-xl space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-indigo-600 flex items-center gap-1.5">
                <PlusCircle className="size-4" /> Registrar e Ativar Novo Ponto de Venda de Rua
              </h3>
              
              <div className="grid gap-4 sm:grid-cols-3 items-end">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground font-semibold">Nome/Identificador do Caixa</Label>
                  <Input 
                    placeholder="Ex: BANCA-CENTRO" 
                    className="h-9 text-xs font-mono font-bold uppercase bg-background"
                    value={posCode}
                    onChange={(e) => setPosCode(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground font-semibold">Tipo do Dispositivo</Label>
                  <Select value={posModel} onValueChange={setPosModel}>
                    <SelectTrigger className="h-9 text-xs bg-background"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="GENERIC_APK">Aplicativo Android (Celular)</SelectItem>
                      <SelectItem value="Gertec GPOS700">Maquininha Gertec GPOS700</SelectItem>
                      <SelectItem value="Sunmi V2">Maquininha Sunmi V2 Portable</SelectItem>
                      <SelectItem value="Sunmi T2">Terminal de Bancada Sunmi T2</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground font-semibold">Protocolo Driver Impressão</Label>
                  <Select value={posSdk} onValueChange={setPosSdk}>
                    <SelectTrigger className="h-9 text-xs bg-background"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ESC_POS_GENERICO">Protocolo ESC/POS Bluetooth/Rede</SelectItem>
                      <SelectItem value="GERTEC10">Driver Gertec Integrado SDK</SelectItem>
                      <SelectItem value="SUNMI20">Driver Sunmi Integrado SDK</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Button
                className="w-full font-bold uppercase tracking-wider text-xs h-10 bg-indigo-600 hover:bg-indigo-700 text-white"
                disabled={provisionMutation.isPending || !posCode.trim()}
                onClick={() => provisionMutation.mutate()}
              >
                {provisionMutation.isPending ? "Publicando Endereço POS..." : "Gerar Token e Vincular ao Servidor"}
              </Button>
            </div>

            {/* LISTAGEM PRINCIPAL: CARDS DE DISPOSITIVOS ATIVOS */}
            <div className="flex items-center justify-between pt-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Smartphone className="size-4" /> Rede de Máquinas Cadastradas (Status de Conexão Real)
              </h3>
              <Button size="sm" variant="ghost" className="h-7 text-xs gap-1" onClick={() => qc.invalidateQueries({ queryKey: ["terminals-hardware-live"] })}>
                <RefreshCw className="size-3" /> Atualizar Rede
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {(terminalsQuery.data ?? []).map((t: any) => {
                const isOnline = t.status === "ONLINE";
                const isAtivo = t.hardware_status === "ATIVADO";
                return (
                  <div key={t.id} className={cn(
                    "panel p-4 border rounded-xl flex flex-col justify-between gap-3 transition-all hover:shadow-md",
                    isOnline ? "border-emerald-500/20 bg-emerald-500/5" : "border-border"
                  )}>
                    <div className="flex items-start justify-between border-b pb-2 border-border/40">
                      <div>
                        <h4 className="font-sans font-bold text-sm text-foreground tracking-tight">{t.code}</h4>
                        <p className="text-[11px] text-muted-foreground">{t.model_name}</p>
                      </div>
                      <span className={cn(
                        "px-2 py-0.5 rounded text-[9px] font-bold font-mono border flex items-center gap-1",
                        isOnline ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20 animate-pulse" : "bg-zinc-500/10 text-zinc-500 border-zinc-500/20"
                      )}>
                        {isOnline ? <Wifi className="size-3" /> : <WifiOff className="size-3" />}
                        {t.status}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-[11px] font-mono">
                      <p className="flex justify-between"><span className="text-muted-foreground">Nº Série Físico:</span> <span className="text-foreground font-semibold">{t.serial_number || "—"}</span></p>
                      <p className="flex justify-between"><span className="text-muted-foreground">Token de Pareamento:</span> <span className="text-indigo-600 font-bold tracking-wider">{t.activation_key || "—"}</span></p>
                      <p className="flex justify-between"><span className="text-muted-foreground">Limite Diário:</span> <span className="text-emerald-600 font-semibold">R$ {Number(t.max_cash_limit || 0).toFixed(2)}</span></p>
                    </div>

                    <div className="pt-1 flex items-center justify-between border-t border-border/40 text-[11px]">
                      <span className="text-muted-foreground font-sans">Segurança da Impressora:</span>
                      <span className={cn(
                        "px-2 py-0.5 rounded-full text-[10px] font-bold font-sans",
                        isAtivo ? "bg-emerald-500/10 text-emerald-500" : "bg-amber-500/10 text-amber-500"
                      )}>
                        {t.hardware_status?.replace("_", " ")}
                      </span>
                    </div>
                  </div>
                );
              })}
              {(terminalsQuery.data ?? []).length === 0 && (
                <p className="text-xs text-muted-foreground italic text-center py-6 col-span-2">Nenhum terminal cadastrado. Digite um nome acima para publicar o primeiro ponto.</p>
              )}
            </div>
          </div>

          {/* COLUNA LATERAL DIREITA: VISUALIZADOR DE CARGA DO APK PARA OPERAÇÃO DE MAQUINA REAL */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <KeyRound className="size-4" /> Tela de Pareamento Rápido (Carga do APK)
            </h3>
            
            <div className="panel p-5 bg-card border border-border rounded-xl space-y-4 text-center">
              {generatedConfig ? (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div className="mx-auto size-32 bg-white rounded-lg p-2 border flex items-center justify-center shadow-inner">
                    <QrCode className="size-28 text-black" />
                  </div>
                  
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground uppercase font-bold">Código de Pareamento de Campo</p>
                    <p className="text-3xl font-mono font-extrabold text-indigo-600 tracking-widest bg-indigo-500/5 py-2 rounded-lg border border-indigo-500/10">
                      {generatedConfig.activation_key}
                    </p>
                  </div>

                  <div className="text-left text-xs bg-muted/50 p-3 rounded-lg border space-y-1.5 font-mono text-[11px]">
                    <p className="font-bold text-foreground font-sans uppercase text-[10px] text-indigo-600">Ficha de Carga de Máquina Real</p>
                    <p className="truncate"><span className="text-muted-foreground">URL Servidor:</span> https://supabase.co</p>
                    <p><span className="text-muted-foreground">ID Máquina:</span> {generatedConfig.code}</p>
                    <p className="truncate"><span className="text-muted-foreground">Nº Série:</span> {generatedConfig.serial_number}</p>
                    <p><span className="text-muted-foreground">Driver SDK:</span> {generatedConfig.sdk_code}</p>
                  </div>

                  <p className="text-[10px] text-muted-foreground font-sans leading-tight">
                    Abra o APK no smartphone ou na maquininha real Gertec/Sunmi, aponte a câmera para o QR Code ou digite o Token de 6 dígitos acima. O dispositivo puxará as configurações e ativará o PDV de rua na hora!
                  </p>
                </div>
              ) : (
                <div className="py-16 space-y-2">
                  <KeyRound className="size-8 text-muted-foreground/40 mx-auto" />
                  <p className="text-xs text-muted-foreground italic max-w-[15rem] mx-auto leading-relaxed">
                    Nenhuma ficha gerada. Registre uma nova máquina ao lado para gerar o Token e o QR Code de ativação do APK de rua.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    </AppShell>
  );
}

export default TerminalsPage;
