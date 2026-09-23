import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { dt } from "@/lib/format";

export const Route = createFileRoute("/results")({
  head: () => ({
    meta: [
      { title: "Resultados publicados — Sorteios Core" },
      {
        name: "description",
        content:
          "Resultados publicados com hash do conjunto de bilhetes e hash do resultado para conferência.",
      },
      { property: "og:title", content: "Resultados publicados — Sorteios Core" },
      {
        property: "og:description",
        content: "Cada resultado publicado traz os hashes que permitem conferência independente.",
      },
    ],
  }),
  component: ResultsPage,
});

interface Prize {
  position: number;
  milhar: string;
  centena: string;
  dezena: string;
  grupo: number;
}

function ResultsPage() {
  const { data } = useQuery({
    queryKey: ["results"],
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("draws")
        .select("*, lottery_types(name,engine)")
        .eq("status", "DRAWN")
        .order("drawn_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  return (
    <AppShell title="Resultados" subtitle="Publicações auditáveis com hashes de verificação">
      <div className="grid gap-3 lg:grid-cols-2">
        {(data ?? []).map((d) => {
          const result = d.result as
            | { numbers?: number[]; prizes?: Prize[] }
            | null;
          return (
            <div key={d.id} className="panel p-5">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <div className="min-w-0">
                  <p className="truncate font-mono text-primary">{d.code}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {(d.lottery_types as { name: string }).name}
                  </p>
                </div>
                <p className="shrink-0 text-xs text-muted-foreground">{dt(d.drawn_at)}</p>
              </div>

              {result?.numbers ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {result.numbers.map((n) => (
                    <span
                      key={n}
                      className="grid size-10 place-items-center rounded-full bg-primary font-semibold tabular-nums text-primary-foreground"
                    >
                      {String(n).padStart(2, "0")}
                    </span>
                  ))}
                </div>
              ) : null}

              {result?.prizes ? (
                <table className="mt-4 w-full text-xs">
                  <thead className="text-muted-foreground">
                    <tr>
                      <th className="py-1 text-left">Prêmio</th>
                      <th className="py-1 text-left">Milhar</th>
                      <th className="py-1 text-left">Centena</th>
                      <th className="py-1 text-left">Dezena</th>
                      <th className="py-1 text-left">Grupo</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono">
                    {result.prizes.map((p) => (
                      <tr key={p.position}>
                        <td className="py-1">{p.position}º</td>
                        <td className="py-1 text-primary">{p.milhar}</td>
                        <td className="py-1">{p.centena}</td>
                        <td className="py-1">{p.dezena}</td>
                        <td className="py-1">{String(p.grupo).padStart(2, "0")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}

              <div className="mt-4 space-y-1 border-t border-border pt-3">
                <p className="break-all font-mono text-[10px] text-muted-foreground">
                  bilhetes: {d.tickets_hash ?? "—"}
                </p>
                <p className="break-all font-mono text-[10px] text-muted-foreground">
                  resultado: {d.result_hash ?? "—"}
                </p>
              </div>
            </div>
          );
        })}
        {(data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum resultado publicado. Trave e sorteie um concurso no painel do motor.
          </p>
        ) : null}
      </div>
    </AppShell>
  );
}
