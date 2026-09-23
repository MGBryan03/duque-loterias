import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ShieldCheck, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusPill } from "@/components/StatusPill";
import { brl, dt } from "@/lib/format";

export const Route = createFileRoute("/verify")({
  validateSearch: (search: Record<string, unknown>) => ({
    c: typeof search["c"] === "string" ? search["c"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Verificar bilhete — Sorteios Core" },
      {
        name: "description",
        content:
          "Consulta pública de autenticidade de bilhete pelo código de verificação impresso no cupom.",
      },
      { property: "og:title", content: "Verificar bilhete — Sorteios Core" },
      {
        property: "og:description",
        content: "Confira concurso, status e hash do bilhete lendo o QR Code do cupom.",
      },
    ],
  }),
  component: VerifyPage,
});

interface VerifyRow {
  ticket_number: string;
  draw_code: string;
  lottery: string;
  status: string;
  amount: number;
  issued_at: string;
  security_hash: string;
  draw_status: string;
  result: unknown;
}

function VerifyPage() {
  const { c } = Route.useSearch();
  const [code, setCode] = useState(c ?? "");
  const [row, setRow] = useState<VerifyRow | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "notfound">("idle");

  async function check(value: string) {
    if (!value) return;
    setState("loading");
    const { data } = await supabase.rpc("verify_ticket", { _verification_code: value });
    const first = (data as unknown as VerifyRow[] | null)?.[0] ?? null;
    setRow(first);
    setState(first ? "idle" : "notfound");
  }

  useEffect(() => {
    if (c) void check(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c]);

  return (
    <div className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto max-w-lg space-y-5">
        <div className="flex items-center gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
            <ShieldCheck className="size-5" aria-hidden />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold">Verificação de bilhete</h1>
            <p className="truncate text-xs text-muted-foreground">
              Consulta pública — apenas informações não sensíveis
            </p>
          </div>
        </div>

        <div className="panel space-y-3 p-5">
          <div className="space-y-1.5">
            <Label htmlFor="code">Código de verificação</Label>
            <Input
              id="code"
              className="font-mono uppercase tracking-widest"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Ex.: 9F2C71A0B3D8"
            />
          </div>
          <Button className="w-full gap-2" onClick={() => check(code)}>
            <Search className="size-4" aria-hidden /> Consultar
          </Button>
        </div>

        {state === "loading" ? (
          <p className="text-center text-sm text-muted-foreground">Consultando…</p>
        ) : null}

        {state === "notfound" ? (
          <div className="panel p-5 text-center text-sm text-destructive">
            Nenhum bilhete encontrado para este código.
          </div>
        ) : null}

        {row ? (
          <div className="panel space-y-3 p-5">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
              <p className="truncate font-mono text-primary">{row.ticket_number}</p>
              <StatusPill status={row.status} />
            </div>
            <dl className="space-y-1 text-sm">
              <Row label="Concurso" value={row.draw_code} />
              <Row label="Modalidade" value={row.lottery} />
              <Row label="Valor" value={brl(row.amount)} />
              <Row label="Emitido em" value={dt(row.issued_at)} />
              <Row label="Situação do concurso" value={row.draw_status} />
            </dl>
            <div className="border-t border-border pt-3">
              <p className="text-xs text-muted-foreground">Hash de segurança</p>
              <p className="break-all font-mono text-[11px]">{row.security_hash}</p>
            </div>
            {row.result ? (
              <pre className="overflow-x-auto rounded-md bg-muted/50 p-3 font-mono text-[11px]">
                {JSON.stringify(row.result, null, 2)}
              </pre>
            ) : null}
          </div>
        ) : null}

        <p className="text-center text-xs text-muted-foreground">
          <Link to="/auth" className="underline underline-offset-4 hover:text-foreground">
            Acesso operacional
          </Link>
        </p>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="truncate text-right font-medium">{value}</dd>
    </div>
  );
}
