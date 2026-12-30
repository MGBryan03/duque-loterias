import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { requireStaff } from "@/lib/require-staff";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { dt } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ShieldAlert, Search, Terminal, User, FileJson, Clock } from "lucide-react";

export const Route = createFileRoute("/audit")({
  beforeLoad: requireStaff,
  head: () => ({
    meta: [
      { title: "Auditoria Central e Logs — Duque Loterias" },
      {
        name: "description",
        content: "Registros administrativos de auditoria com filtro e paginação no servidor.",
      },
    ],
  }),
  component: AuditPage,
});

function AuditPage() {
  const { isStaff } = useAuth();
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState("TODOS");
  const [page, setPage] = useState(0);
  const pageSize = 50;
  const auditQuery = useQuery({
    queryKey: ["audit-logs", filterType, searchTerm, page],
    enabled: isStaff,
    queryFn: async () => {
      let query = supabase
        .from("audit_logs")
        .select("id,event_type,actor_id,terminal_id,draw_id,ticket_id,payload,ip,created_at", {
          count: "exact",
        })
        .order("created_at", { ascending: false })
        .range(page * pageSize, page * pageSize + pageSize - 1);
      if (filterType !== "TODOS") query = query.eq("event_type", filterType);
      const term = searchTerm.trim().replace(/[%_,()]/g, "");
      if (term) query = query.or(`event_type.ilike.%${term}%,ip.ilike.%${term}%`);
      const { data, error, count } = await query;
      if (error) throw error;
      return { rows: data ?? [], count: count ?? 0 };
    },
  });
  const logsFiltrados = auditQuery.data?.rows ?? [];
  const total = auditQuery.data?.count ?? 0;
  return (
    <AppShell
      title="Auditoria Geral do Sistema"
      subtitle="Fonte única audit_logs, filtro no servidor e páginas de 50 registros. Retenção e exportação dependem de política aprovada."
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
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(0);
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Terminal className="size-3.5" /> Tipo de Evento
            </Label>
            <Select
              value={filterType}
              onValueChange={(v) => {
                setFilterType(v);
                setPage(0);
              }}
            >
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
            {total} registros no filtro · página {page + 1}
          </div>
        </div>

        {/* LISTAGEM EM ESTILO LINHA DO TEMPO CRONOLÓGICA BRUTA */}
        <div className="space-y-3">
          {logsFiltrados.map((log) => {
            const tipoEvento = log.event_type || "LOG_SISTEMA";
            const isCritical = ["TERMINAL_BLOQUEADO", "LIMIT_EXCEEDED", "BLOQUEADO"].includes(
              tipoEvento,
            );
            const isSuccess = ["CONCURSO_SORTEADO", "APOSTA_EMITIDA", "ISSUED"].includes(
              tipoEvento,
            );

            const payloadTecnico =
              log.payload && typeof log.payload === "object" && !Array.isArray(log.payload)
                ? Object.fromEntries(
                    Object.entries(log.payload).filter(
                      ([k]) => !/senha|password|token|secret|chave/i.test(k),
                    ),
                  )
                : null;

            return (
              <div
                key={log.id}
                className={cn(
                  "panel p-4 border transition-all hover:bg-muted/10",
                  isCritical
                    ? "border-rose-500/20 bg-rose-500/5"
                    : isSuccess
                      ? "border-emerald-500/20 bg-emerald-500/5"
                      : "border-border",
                )}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b pb-2 border-border/40">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded text-[10px] font-bold font-mono tracking-wide",
                        isCritical
                          ? "bg-rose-500/10 text-rose-500"
                          : isSuccess
                            ? "bg-emerald-500/10 text-emerald-500"
                            : "bg-indigo-500/10 text-indigo-500",
                      )}
                    >
                      {tipoEvento}
                    </span>

                    <span className="flex items-center gap-1 text-xs text-foreground font-semibold">
                      <User className="size-3.5 text-muted-foreground" />{" "}
                      {log.actor_id || "sistema"}
                    </span>

                    <span className="flex items-center gap-1 text-xs font-mono text-muted-foreground bg-muted/60 px-2 py-0.5 rounded border border-border/40">
                      <Terminal className="size-3.5" /> {log.terminal_id || "web-admin"}
                    </span>
                  </div>

                  <div className="text-[11px] font-mono text-muted-foreground flex items-center gap-1">
                    <Clock className="size-3.5" /> {dt(log.created_at)}
                  </div>
                </div>

                <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_20rem] items-start">
                  <div className="space-y-1">
                    <p className="text-xs text-foreground font-medium leading-relaxed">
                      {`Evento ${tipoEvento} registrado na fonte canônica de auditoria.`}
                    </p>
                    <p className="text-[10px] font-mono text-muted-foreground/70">
                      Origem da Requisição:{" "}
                      <span className="underline">{log.ip || "não registrado"}</span>
                    </p>
                  </div>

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

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              className="rounded border px-3 py-1.5 disabled:opacity-40"
              disabled={page === 0}
              onClick={() => setPage((v) => Math.max(0, v - 1))}
            >
              Anterior
            </button>
            <span>
              {total === 0 ? 0 : page * pageSize + 1}–
              {Math.min(total, page * pageSize + logsFiltrados.length)} de {total}
            </span>
            <button
              type="button"
              className="rounded border px-3 py-1.5 disabled:opacity-40"
              disabled={(page + 1) * pageSize >= total}
              onClick={() => setPage((v) => v + 1)}
            >
              Próxima
            </button>
          </div>
          {auditQuery.isError && (
            <p className="text-xs text-rose-500">
              Falha ao consultar auditoria. Nenhum registro foi inferido.
            </p>
          )}
          {logsFiltrados.length === 0 && !auditQuery.isLoading && (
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
