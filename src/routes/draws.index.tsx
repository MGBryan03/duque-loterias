import { createFileRoute, Link } from "@tanstack/react-router";
import { requireStaff } from "@/lib/require-staff";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { StatusPill } from "@/components/StatusPill";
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
import { dt, friendlyError } from "@/lib/format";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/draws/")({
  beforeLoad: requireStaff,
  head: () => ({
    meta: [
      { title: "Concursos — Duque Loterias" },
      {
        name: "description",
        content:
          "Crie, acompanhe e encerre concursos com janelas de abertura, fechamento e sorteio.",
      },
      { property: "og:title", content: "Concursos — Duque Loterias" },
      {
        property: "og:description",
        content: "Janelas de aposta, travamento e publicação de resultado em um só lugar.",
      },
    ],
  }),
  component: DrawsPage,
});

function DrawsPage() {
  const qc = useQueryClient();
  const { isAdmin, isStaff } = useAuth();
  const [open, setOpen] = useState(false);
  const [typeId, setTypeId] = useState("");
  const [code, setCode] = useState("");
  const [closeIn, setCloseIn] = useState("60");

  const types = useQuery({
    queryKey: ["lottery-types"],
    enabled: isStaff,
    queryFn: async () => {
      const { data, error } = await supabase.from("lottery_types").select("*").order("code");
      if (error) throw error;
      return data;
    },
  });

  const draws = useQuery({
    queryKey: ["draws"],
    enabled: isStaff,
    refetchInterval: 20000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("draws")
        .select("*, lottery_types(code,name)")
        .order("draw_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      const minutes = Number(closeIn) || 60;
      const start = new Date();
      const close = new Date(Date.now() + minutes * 60000);
      const drawAt = new Date(close.getTime() + 5 * 60000);
      const { error } = await supabase.rpc("create_draw", {
        _lottery_type_id: typeId,
        _code: code,
        _start_at: start.toISOString(),
        _close_at: close.toISOString(),
        _draw_at: drawAt.toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Concurso criado");
      setOpen(false);
      setCode("");
      qc.invalidateQueries({ queryKey: ["draws"] });
    },
    onError: (e: Error) => toast.error(friendlyError(e.message)),
  });

  return (
    <AppShell
      title="Concursos"
      subtitle="Janela de apostas, travamento e publicação de resultado"
      actions={
        isAdmin ? (
          <Button size="sm" className="gap-1.5" onClick={() => setOpen((v) => !v)}>
            <Plus className="size-4" aria-hidden /> Novo concurso
          </Button>
        ) : null
      }
    >
      {open ? (
        <div className="panel mb-4 grid gap-3 p-5 sm:grid-cols-4">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Modalidade</Label>
            <Select value={typeId} onValueChange={setTypeId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {(types.data ?? []).map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="code">Código</Label>
            <Input id="code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cin">Fecha em (min)</Label>
            <Input
              id="cin"
              inputMode="numeric"
              value={closeIn}
              onChange={(e) => setCloseIn(e.target.value.replace(/\D/g, ""))}
            />
          </div>
          <div className="sm:col-span-4">
            <Button disabled={!typeId || !code || create.isPending} onClick={() => create.mutate()}>
              {create.isPending ? "Criando…" : "Criar concurso"}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="panel overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-left">Código</th>
              <th className="px-4 py-3 text-left">Modalidade</th>
              <th className="px-4 py-3 text-left">Fecha</th>
              <th className="px-4 py-3 text-left">Sorteio</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {(draws.data ?? []).map((d) => (
              <tr key={d.id} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-3 font-mono text-primary">{d.code}</td>
                <td className="px-4 py-3">
                  {(d.lottery_types as { name: string } | null)?.name ?? "—"}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{dt(d.close_at)}</td>
                <td className="px-4 py-3 text-muted-foreground">{dt(d.draw_at)}</td>
                <td className="px-4 py-3">
                  <StatusPill status={d.status} />
                </td>
                <td className="px-4 py-3 text-right">
                  <Button asChild size="sm" variant="outline">
                    <Link to="/draws/$id" params={{ id: d.id }}>
                      Motor
                    </Link>
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
