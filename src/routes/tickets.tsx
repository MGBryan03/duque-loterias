import { createFileRoute } from "@tanstack/react-router";
import { requireStaff } from "@/lib/require-staff";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { StatusPill } from "@/components/StatusPill";
import { Input } from "@/components/ui/input";
import { brl, dt } from "@/lib/format";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/tickets")({
  beforeLoad: requireStaff,
  head: () => ({
    meta: [
      { title: "Bilhetes emitidos — Duque Loterias" },
      {
        name: "description",
        content: "Consulte bilhetes emitidos, valores, dezenas e hash de integridade.",
      },
    ],
  }),
  component: TicketsPage,
});

// 🎰 FUNÇÃO AUXILIAR CIRÚRGICA: Traduz o objeto JSONB dados_aposta em texto formatado para a tabela
type BetJson = {
  type?: string;
  groups?: unknown[];
  numbers?: unknown[];
  group?: unknown;
  number?: unknown;
  position?: unknown;
};
function renderizarTextoAposta(ticket: { dados_aposta?: unknown; bet_data?: unknown }): string {
  const raw = ticket.dados_aposta || ticket.bet_data;
  const json = raw && typeof raw === "object" ? (raw as BetJson) : null;
  if (!json) return "—";

  // Se for uma aposta tradicional do Jogo do Bicho
  if (json.type) {
    if (json.type === "DUQUE_GRUPO" || json.type === "TERNO_GRUPO") {
      const grupos = Array.isArray(json.groups)
        ? json.groups.map((g) => String(g).padStart(2, "0")).join(" x ")
        : "";
      return `${json.type.replace("_", " ")}: ${grupos} [Prêmio ${json.position || 1}]`;
    }
    if (json.type === "DUQUE_DEZENA") {
      const dezenas = Array.isArray(json.numbers)
        ? json.numbers.map((n) => String(n).padStart(2, "0")).join(" x ")
        : "";
      return `DUQUE DE DEZENA: ${dezenas} [Prêmio ${json.position || 1}]`;
    }
    if (json.type === "GRUPO") {
      return `GRUPO: ${String(json.group || "").padStart(2, "0")} [Prêmio ${json.position || 1}]`;
    }
    return `${json.type}: ${json.number || ""} [Prêmio ${json.position || 1}]`;
  }

  // Se for volante numérico comum (Mega/Quina)
  if (Array.isArray(json.numbers)) {
    return json.numbers.map((n) => String(n).padStart(2, "0")).join(" - ");
  }

  return typeof json === "object" ? JSON.stringify(json) : String(json);
}
function TicketsPage() {
  const { isStaff } = useAuth();
  const [q, setQ] = useState("");

  const { data } = useQuery({
    queryKey: ["tickets"],
    enabled: isStaff,
    refetchInterval: 10000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tickets")
        .select(
          "id, ticket_number, verification_code, security_hash, amount, issued_at, status, prize_won, bet_data, dados_aposta, draws(code), terminals(code)",
        )
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data;
    },
  });

  // Filtro de buscas adaptado para varrer o texto tratado do JSONB sem quebrar as strings
  const rows = (data ?? []).filter((t) => {
    if (!q) return true;
    const apostaTexto = renderizarTextoAposta(t);
    const termoBusca = q.toLowerCase();

    return (
      (t.ticket_number && t.ticket_number.toLowerCase().includes(termoBusca)) ||
      (t.verification_code && t.verification_code.toLowerCase().includes(termoBusca)) ||
      apostaTexto.toLowerCase().includes(termoBusca)
    );
  });

  return (
    <AppShell
      title="Bilhetes"
      subtitle="Registro append-only com hash de integridade e auditoria anti-fraude"
    >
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
            {rows.map((t) => {
              const textoAposta = renderizarTextoAposta(t);
              return (
                <tr
                  key={t.id}
                  className="border-b border-border/60 last:border-0 hover:bg-muted/20"
                >
                  <td className="px-4 py-3">
                    <p className="font-mono text-primary font-bold">{t.ticket_number}</p>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      {t.security_hash ? t.security_hash.slice(0, 24) : "—"}…
                    </p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {(Array.isArray(t.draws)
                      ? t.draws[0]?.code
                      : (t.draws as { code?: string } | null)?.code) ?? "—"}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {(Array.isArray(t.terminals)
                      ? t.terminals[0]?.code
                      : (t.terminals as { code?: string } | null)?.code) ?? "—"}
                  </td>
                  {/* EXIBIÇÃO TRATADA: Extrai os palpites dinamicamente da estrutura JSONB */}
                  <td className="px-4 py-3 font-mono text-xs text-foreground font-semibold">
                    {textoAposta}
                  </td>
                  {/* MOTOR DE APURAÇÃO: Alinhado para receber o processamento do caixa */}
                  <td className="px-4 py-3 font-mono text-xs text-emerald-500 font-bold">
                    {t.prize_won && t.prize_won > 0
                      ? `PREMIADO (R$ ${t.prize_won})`
                      : t.status === "PENDENTE"
                        ? "AGUARDANDO..."
                        : "NÃO PREMIADO"}
                  </td>
                  <td className="px-4 py-3 font-semibold">{brl(t.amount)}</td>
                  <td className="px-4 py-3 text-muted-foreground text-xs">{dt(t.issued_at)}</td>
                  <td className="px-4 py-3">
                    {/* 🌟 CORES DOS STATUS CALIBRADAS: Verde para GANHOU, Vermelho para PERDEU e Azul para EMITIDO */}
                    <span
                      className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider font-sans border text-center min-w-[90px] ${
                        t.status === "GANHOU" || t.status === "PREMIADO"
                          ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                          : t.status === "PERDEU"
                            ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                            : "bg-blue-500/10 text-blue-400 border-blue-500/20"
                      }`}
                    >
                      {t.status === "PREMIADO" || t.status === "GANHOU" ? "🏆 GANHOU" : t.status}
                    </span>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                  Nenhum bilhete encontrado.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}

export default TicketsPage;
