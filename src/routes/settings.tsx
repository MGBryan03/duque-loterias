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

  // FUNÇÃO CORRIGIDA E ADAPTADA COM AS VARIÁVEIS REAIS DO LOVABLE
  const executarTesteImpressaoReal = async () => {
    // 1. Validação obrigatória do PIN para liberar a tela
    if (pin.length < 4) {
      toast.error("Informe um PIN com pelo menos 4 dígitos");
      return;
    }

    // Libera visualmente a tela oculta
    setUnlocked(true);

    // 2. Coleta os dados reais selecionados na tela
    const codigoDoTerminalSelecionado = terminalId || "POS-01-MOCK";
    
    const configuracaoDaTela: TerminalConfig = {
      modelo_nome: "Terminal POS Android Conectado",
      serial_maquina: `SERIAL-${codigoDoTerminalSelecionado}`, 
      sdk_identificador: sdk, // Usa o SDK selecionado no dropdown (GERTEC10, SUNMI20, etc.)
      chave_ativacao: `KEY-AUTH-${codigoDoTerminalSelecionado}`, 
      status_banca: 'ATIVO'
    };

    // 3. Bilhete simulado do Jogo do Bicho
    const bilheteDeTeste: BilheteBichoPrint = {
      bilhete_id: "TKT-" + Math.floor(100000 + Math.random() * 900000),
      concurso_id: "CONC-101",
      data_hora: new Date().toLocaleString('pt-BR'),
      modalidade: "Milhar",
      palpite_numeros: "1234",
      valor_jogado: 10.00,
      hash_autenticacao: "sha256_simulado_v3_banca_inviolavel"
    };

    // 4. Dispara o JSON para o arquivo driverMaquina.ts
    const resultado = await enviarDadosParaMaquininha(configuracaoDaTela, bilheteDeTeste);

    if (resultado.sucesso) {
      toast.success(resultado.mensagem);
      console.log("=== SUCESSO NO TESTE DE IMPRESSÃO ===");
    } else {
      toast.error(resultado.mensagem);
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
            onClick={executarTesteImpressaoReal}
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

              <Button 
                className="w-full" 
                onClick={() => save.mutate()}
                disabled={save.isPending}
              >
                {save.isPending ? "Salvando..." : "Salvar Configuração no Servidor"}
              </Button>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Printer className="size-4" /> Pré-visualização da Bobina Térmica
            </h3>
            <div className="bg-white text-black p-4 rounded-md shadow-inner border border-gray-200 min-h-[300px]">
              {layout ? (
                <ReceiptPreview layout={layout} />
              ) : (
                <p className="text-xs text-gray-400 text-center pt-20">Carregando layout do driver...</p>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
