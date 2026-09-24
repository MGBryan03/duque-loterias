import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { StatusPill } from "@/components/StatusPill";
import { Input } from "@/components/ui/input";
import { brl, dt } from "@/lib/format";

export const Route = createFileRoute("/tickets")({
  head: () => ({
    meta: [
      { title: "Bilhetes emitidos — Sorteios Core" },
      {
        name: "description",
        content: "Consulte bilhetes emitidos, valores, terminais de origem e hash de integridade.",
      },
      { property: "og:title", content: "Bilhetes emitidos — Sorteios Core" },
      {
        property: "og:description",
        content: "Histórico completo de bilhetes com hash SHA-256 de cada emissão.",
      },
    ],
  }),
  component: TicketsPage,
});

function TicketsPage() {
  const [q, setQ] = useState("");

  const { data } = useQuery({
    queryKey: ["tickets"],
    refetchInterval: 10000, // Atualiza a lista a cada 10 segundos automaticamente
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tickets")
        .select("*, draws(code), terminals(code)")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data;
    },
  });

  const rows = (data ?? []).filter((t) =>
    q
      ? `${t.ticket_number} ${t.verification_code} ${t.bet_summary} ${t.numeros_apurados}`
          .toLowerCase()
          .includes(q.toLowerCase())
      : true,
  );

  return (
    <AppShell title="Bilhetes" subtitle="Registro append-only com hash de integridade e auditoria anti-fraude">
      <div className="mb-4 max-w-sm">
        <Input
          placeholder="Buscar por número, código de verificação ou aposta"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="panel overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-left">Bilhete</th>
              <th className="px-4 py-3 text-left">Concurso</th>
              <th className="px-4 py-3 text-left">Terminal</th>
              <th className="px-4 py-3 text-left">Aposta</th>
              <th className="px-4 py-3 text-left">Resultado Oficial</th>
              <th className="px-4 py-3 text-left">Valor</th>
              <th className="px-4 py-3 text-left">Emitido</th>
              <th className="px-4 py-3 text-left">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-3">
                  <p className="font-mono text-primary font-bold">{t.ticket_number}</p>
                  <p className="font-mono text-[10px] text-muted-foreground">
                    {t.security_hash ? t.security_hash.slice(0, 24) : "—"}…
                  </p>
                </td>
                <td className="px-4 py-3 font-mono text-xs">
                  {(t.draws as { code: string } | null)?.code ?? "—"}
                </td>
                <td className="px-4 py-3 font-mono text-xs">
                  {(t.terminals as { code: string } | null)?.code ?? "—"}
                </td>
                {/* EXIBIÇÃO TRATADA DO PALPITE DO PARTICIPANTE */}
                <td className="px-4 py-3 font-mono text-xs text-foreground font-semibold">
                  {t.bet_summary || "—"}
                </td>
                {/* COLUNA DE CONFERÊNCIA INJETADA DIRETO DO MOTOR DE SORTEIOS */}
                <td className="px-4 py-3 font-mono text-xs text-emerald-500 font-bold">
                  {t.numeros_apurados || "AGUARDANDO..."}
                </td>
                <td className="px-4 py-3 font-semibold">{brl(t.amount)}</td>
                <td className="px-4 py-3 text-muted-foreground text-xs">{dt(t.issued_at)}</td>
                <td className="px-4 py-3">
                  <StatusPill status={t.status} />
                </td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                  Nenhum bilhete emitido ainda. Abra o PDV para registrar a primeira aposta.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
