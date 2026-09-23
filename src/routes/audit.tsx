import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Input } from "@/components/ui/input";
import { dt } from "@/lib/format";

export const Route = createFileRoute("/audit")({
  head: () => ({
    meta: [
      { title: "Auditoria — Sorteios Core" },
      {
        name: "description",
        content:
          "Trilha de auditoria append-only: emissões, travamentos, sorteios, publicações e mudanças de configuração.",
      },
      { property: "og:title", content: "Auditoria — Sorteios Core" },
      {
        property: "og:description",
        content: "Todos os eventos críticos da operação em uma trilha imutável.",
      },
    ],
  }),
  component: AuditPage,
});

function AuditPage() {
  const [q, setQ] = useState("");

  const { data } = useQuery({
    queryKey: ["audit"],
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return data;
    },
  });

  const rows = (data ?? []).filter((l) =>
    q ? l.event_type.toLowerCase().includes(q.toLowerCase()) : true,
  );

  return (
    <AppShell
      title="Auditoria"
      subtitle="Registros append-only — não podem ser alterados nem removidos"
    >
      <div className="mb-4 max-w-sm">
        <Input
          placeholder="Filtrar por tipo de evento"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="panel divide-y divide-border">
        {rows.map((l) => (
          <div key={l.id} className="grid gap-1 p-4 sm:grid-cols-[10rem_12rem_minmax(0,1fr)]">
            <p className="font-mono text-xs text-primary">{l.event_type}</p>
            <p className="text-xs text-muted-foreground">{dt(l.created_at)}</p>
            <p className="min-w-0 truncate font-mono text-[11px] text-muted-foreground">
              {JSON.stringify(l.payload)}
            </p>
          </div>
        ))}
        {rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            Nenhum evento registrado ainda.
          </p>
        ) : null}
      </div>
    </AppShell>
  );
}
