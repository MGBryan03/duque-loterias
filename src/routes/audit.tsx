import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dt } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ShieldAlert, Search, Terminal, User, FileJson, Clock } from "lucide-react";

export const Route = createFileRoute("/audit")({
  head: () => ({
    meta: [
      { title: "Auditoria Central e Logs — Sorteios Core" },
      { name: "description", content: "Registros append-only imutáveis para segurança contábil e de rede." },
    ],
  }),
  component: AuditPage,
});

function AuditPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState("TODOS");

  // Consulta mestre adaptada com fallback para ler logs sem estourar o limite de requisições de rede
  const auditQuery = useQuery({
    queryKey: ["banca-audit-logs-heavy", filterType],
    refetchInterval: 15000, 
    queryFn: async () => {
      // Tenta ler primeiramente da tabela banca_audit_logs; caso falte, mira em audit_logs
      let q = supabase
        .from("banca_audit_logs")
        .select("*");

      const testCheck = await supabase.from("banca_audit_logs").select("id").limit(1);
      if (testCheck.error) {
        q = supabase.from("audit_logs").select("*");
      }

      q = q.order("created_at", { ascending: false }).limit(150);

      if (filterType !== "TODOS") {
        q = q.eq("event_type", filterType);
      }

      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });

  // FILTRO INTELIGENTE E BLINDADO: Protegido contra variáveis nulas na varredura de strings
  const logsFiltrados = (auditQuery.data ?? []).filter((log: any) => {
    const termo = searchTerm.toLowerCase();
    
    const details = String(log.details || log.event_type || "").toLowerCase();
    const operator = String(log.operator_user || log.actor_id || "sistema").toLowerCase();
    const terminal = String(log.terminal_code || log.terminal_id || "web").toLowerCase();
    const eventType = String(log.event_type || "").toLowerCase();

    return (
      details.includes(termo) ||
      operator.includes(termo) ||
      terminal.includes(termo) ||
      eventType.includes(termo)
    );
  });
  return (
    <AppShell
      title="Auditoria Geral do Sistema"
      subtitle="Registros append-only à prova de falhas. Logs de rede e de ações administrativas imutáveis."
    >
      <div className="space-y-4">
        {/* BARRA DE FILTROS AVANÇADOS */}
        <div className="panel grid gap-4 p-4 sm:grid-cols-2 md:grid-cols-3 items-end">
          <div className="space-y-1.5">
            <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Search className="size-3.5" /> Busca Rápida
            </Label>
            <Input
              placeholder="Filtrar por operador, máquina ou texto..."
              className="h-9 text-xs"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Terminal className="size-3.5" /> Tipo de Evento
            </Label>
            <Select value={filterType} onValueChange={setFilterType}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Selecione o filtro" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="TODOS">Todos os Eventos</SelectItem>
                <SelectItem value="CONCURSO_SORTEADO">Concursos Sorteados</SelectItem>
                <SelectItem value="APOSTA_EMITIDA">Apostas Emitidas (POS)</SelectItem>
                <SelectItem value="TERMINAL_BLOQUEADO">Bloqueios de Terminais</SelectItem>
                <SelectItem value="COMISSAO_ALTERADA">Configurações Financeiras</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="bg-muted/40 border p-2 rounded text-right font-mono text-[11px] text-muted-foreground h-9 flex items-center justify-end gap-1.5">
            <Clock className="size-3.5 animate-pulse text-indigo-500" />
            Sincronizado: {logsFiltrados.length} registros exibidos
          </div>
        </div>

        {/* LISTAGEM EM ESTILO LINHA DO TEMPO CRONOLÓGICA BRUTA */}
        <div className="space-y-3">
          {logsFiltrados.map((log: any) => {
            const tipoEvento = log.event_type || "LOG_SISTEMA";
            const isCritical = ["TERMINAL_BLOQUEADO", "LIMIT_EXCEEDED", "BLOQUEADO"].includes(tipoEvento);
            const isSuccess = ["CONCURSO_SORTEADO", "APOSTA_EMITIDA", "ISSUED"].includes(tipoEvento);
            
            // Tratamento unificado de dados do payload técnico JSON
            const payloadTecnico = log.new_values || log.payload || null;

            return (
              <div 
                key={log.id} 
                className={cn(
                  "panel p-4 border transition-all hover:bg-muted/10",
                  isCritical ? "border-rose-500/20 bg-rose-500/5" : 
                  isSuccess ? "border-emerald-500/20 bg-emerald-500/5" : "border-border"
                )}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b pb-2 border-border/40">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn(
                      "px-2 py-0.5 rounded text-[10px] font-bold font-mono tracking-wide",
                      isCritical ? "bg-rose-500/10 text-rose-500" :
                      isSuccess ? "bg-emerald-500/10 text-emerald-500" : "bg-indigo-500/10 text-indigo-500"
                    )}>
                      {tipoEvento}
                    </span>
                    
                    <span className="flex items-center gap-1 text-xs text-foreground font-semibold">
                      <User className="size-3.5 text-muted-foreground" /> {log.operator_user || log.actor_id || "sistema"}
                    </span>

                    <span className="flex items-center gap-1 text-xs font-mono text-muted-foreground bg-muted/60 px-2 py-0.5 rounded border border-border/40">
                      <Terminal className="size-3.5" /> {log.terminal_code || log.terminal_id || "web-admin"}
                    </span>
                  </div>

                  <div className="text-[11px] font-mono text-muted-foreground flex items-center gap-1">
                    <Clock className="size-3.5" /> {dt(log.created_at)}
                  </div>
                </div>

                <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_20rem] items-start">
                  <div className="space-y-1">
                    <p className="text-xs text-foreground font-medium leading-relaxed">
                      {log.details || `Registro operacional automático de evento ${tipoEvento}.`}
                    </p>
                    <p className="text-[10px] font-mono text-muted-foreground/70">
                      Origem da Requisição: <span className="underline">{log.ip_address || log.ip || "127.0.0.1"}</span>
                    </p>
                  </div>

                  {/* VISUALIZADOR DE PAYLOAD TÉCNICO RESISTENTE A CRASHES */}
                  {payloadTecnico && Object.keys(payloadTecnico).length > 0 && (
                    <div className="bg-background/80 p-2 rounded border border-border/60 text-[10px] font-mono space-y-1">
                      <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                        <FileJson className="size-3" /> Payload Técnico (JSON)
                      </span>
                      <pre className="overflow-x-auto text-indigo-600 block max-h-[4rem] whitespace-pre-wrap truncate">
                        {JSON.stringify(payloadTecnico)}
                      </pre>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {logsFiltrados.length === 0 && (
            <div className="panel p-8 text-center text-xs text-muted-foreground italic space-y-2 border-dashed">
              <ShieldAlert className="size-6 mx-auto text-muted-foreground" />
              <p>Nenhum registro de auditoria encontrado correspondente aos filtros ativos.</p>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

export default AuditPage;
