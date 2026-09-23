import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { KeyRound, Printer, ShieldAlert } from "lucide-react";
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
import { PrinterFactory } from "@/lib/printers/printer_factory";
import type { ReceiptLayout } from "@/lib/printers/printer_service";
import { friendlyError } from "@/lib/format";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";


import { enviarDadosParaMaquininha } from "../driverMaquina";
import { TerminalConfig, BilheteBichoPrint } from "../integrations/supabase/types";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Configurações de hardware e SDK — Sorteios Core" },
      {
        name: "description",
        content:
          "Ative o SDK da impressora de cada terminal e veja o cupom térmico que cada driver produz.",
      },
      { property: "og:title", content: "Configurações de hardware e SDK" },
      {
        property: "og:description",
        content: "Código de ativação do SDK, pré-visualização do cupom e teste de impressão.",
      },
    ],
  }),
  component: SettingsPage,
});

const SAMPLE = {
  ticketNumber: "20260919-AB12CD34EF",
  verificationCode: "9F2C71A0B3D8",
  securityHash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  drawCode: "MEGA-DEMO-01",
  lotteryName: "Mega — 6 dezenas",
  betSummary: ["04 - 11 - 23 - 35 - 42 - 58"],
  amount: 2.5,
  issuedAt: "19/09/2026 20:41:03",
  retailerName: "Rede Demo Centro (FICTÍCIO)",
  terminalCode: "POS-01",
  drawAt: "19/09/2026 21:00:00",
};

function SettingsPage() {
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const [terminalId, setTerminalId] = useState("");
  const [sdk, setSdk] = useState("COMPROVANTE_PADRAO");
  const [pin, setPin] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [layout, setLayout] = useState<ReceiptLayout | null>(null);

const executarTesteImpressaoReal = async () => {
  // 1. Definição segura das variáveis para evitar que o sistema trave
  // O código tenta ler o que o Lovable criou; se não achar, usa um texto de teste.
  const serialDaMaquina = typeof serialInput !== 'undefined' ? serialInput : "SERIAL-SIMULADO-1234";
  const sdkDaMaquina = typeof sdkInput !== 'undefined' ? sdkInput : "GERTEC10";
  const chaveDaMaquina = typeof chaveInput !== 'undefined' ? chaveInput : "CHAVE-TESTE-998877";

  const configuracaoDaTela: TerminalConfig = {
    modelo_nome: "Terminal de Teste Físico",
    serial_maquina: serialDaMaquina, 
    sdk_identificador: sdkDaMaquina, 
    chave_ativacao: chaveDaMaquina, 
    status_banca: 'ATIVO'
  };

  // 2. Bilhete simulado do Jogo do Bicho
  const bilheteDeTeste: BilheteBichoPrint = {
    bilhete_id: "TKT-" + Math.floor(100000 + Math.random() * 900000),
    concurso_id: "CONC-101",
    data_hora: new Date().toLocaleString('pt-BR'),
    modalidade: "Milhar",
    palpite_numeros: "1234",
    valor_jogado: 10.00,
    hash_autenticacao: "sha256_simulado_v3_banca_inviolavel"
  };

  // 3. Dispara para o nosso arquivo driverMaquina.ts
  const resultado = await enviarDadosParaMaquininha(configuracaoDaTela, bilheteDeTeste);

  if (resultado.sucesso) {
    alert(`✅ ${resultado.mensagem}\n\nAbra o console (F12) para ver o JSON completo enviado!`);
  } else {
    alert(`❌ Falha no SDK: ${resultado.mensagem}`);
  }
};


  const terminals = useQuery({
    queryKey: ["settings-terminals"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("terminals")
        .select("id,code,sdk_code,printer_status")
        .order("code");
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (!terminalId && terminals.data?.length) {
      setTerminalId(terminals.data[0]!.id);
      setSdk(terminals.data[0]!.sdk_code);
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
      qc.invalidateQueries({ queryKey: ["terminals"] });
    },
    onError: (e: Error) => toast.error(friendlyError(e.message)),
  });

  return (
    <AppShell
      title="Configurações · Hardware · Impressora"
      subtitle="Área restrita a administradores"
    >
      {!isAdmin ? (
        <div className="panel flex items-start gap-3 p-5">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <div>
            <p className="text-sm font-medium">Acesso restrito</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Somente ADMIN ou SUPER_ADMIN podem ativar SDKs de impressora. Peça a liberação do seu
              papel a um administrador.
            </p>
          </div>
        </div>
      ) : !unlocked ? (
        <div className="panel max-w-sm space-y-3 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="size-4 text-primary" aria-hidden /> Confirmação adicional
          </h2>
          <p className="text-sm text-muted-foreground">
            Digite o PIN operacional para liberar as configurações de hardware.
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
          <Button
            className="w-full"
            onClick={executarTesteImpressaoReal
              /*() =>
              pin.length >= 4
                ? setUnlocked(true)
                : toast.error("Informe um PIN com pelo menos 4 dígitos")
            */ }
          >
            Ativar SDK neste terminal 
          </Button>
          <p className="text-[11px] text-muted-foreground">
            O PIN é uma segunda barreira de operação. A autorização real é verificada no servidor a
            cada alteração.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="space-y-4">
            <div className="panel space-y-4 p-5">
              <div className="space-y-1.5">
                <Label>Terminal</Label>
                <Select
                  value={terminalId}
                  onValueChange={(v) => {
                    setTerminalId(v);
                    const t = terminals.data?.find((x) => x.id === v);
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
                <div className="grid gap-2">
                  {PrinterFactory.supported.map((s) => (
                    <button
                      key={s.code}
                      type="button"
                      onClick={() => setSdk(s.code)}
                      className={cn(
                        "rounded-lg border p-3 text-left transition-colors",
                        sdk === s.code
                          ? "border-primary bg-primary/10"
                          : "border-border hover:border-primary/40",
                      )}
                    >
                      <p className="font-mono text-sm font-semibold">{s.label}</p>
                      <p className="text-xs text-muted-foreground">{s.description}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button disabled={save.isPending} onClick={() => save.mutate()}>
                  {save.isPending ? "Ativando…" : "Ativar SDK neste terminal"}
                </Button>
                <Button
                  variant="outline"
                  className="gap-1.5"
                  onClick={async () => {
                    const p = PrinterFactory.create(sdk);
                    await p.initialize();
                    setLayout(await p.printTest());
                    toast.success("Impressão de teste gerada");
                  }}
                >
                  <Printer className="size-4" aria-hidden /> Imprimir teste
                </Button>
              </div>

              <p className="text-[11px] text-muted-foreground">
                O código de ativação é configuração de licenciamento interno, não um segredo
                criptográfico. Credenciais reais ficam no cofre de segredos do servidor.
              </p>
            </div>
          </div>

          <div className="panel p-5">
            <h2 className="mb-4 text-sm font-semibold">Pré-visualização do cupom</h2>
            {layout ? (
              <ReceiptPreview
                layout={layout}
                qrPayload={`${typeof window !== "undefined" ? window.location.origin : ""}/verify?c=${SAMPLE.verificationCode}`}
              />
            ) : (
              <p className="text-sm text-muted-foreground">Carregando driver…</p>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
