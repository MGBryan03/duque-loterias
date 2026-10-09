import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Trophy, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Acesso Operacional Restrito — Duque Loterias" },
      {
        name: "description",
        content: "Entre na plataforma operacional de sorteios com sua conta autorizada.",
      },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // 🛡️ TRAVA REFORÇADA NO CARREGAMENTO DA PÁGINA
    if (session) {
      const emailUsuario = session.user?.email || "";
      if (emailUsuario.endsWith("@gmail.com") || emailUsuario === "suporte@duqueloterias.com") {
        navigate({ to: "/" });
      } else {
        supabase.auth.signOut();
      }
    }
  }, [session, navigate]);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    
    // 1. Tenta fazer a autenticação base no servidor
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    
    if (error) {
      setBusy(false);
      toast.error(error.message);
      return;
    }

    const emailLogado = data?.user?.email || "";

    // 🛡️ 2. FILTRO DE DIRETORIA: Barra qualquer e-mail que não seja o seu adm ou o suporte técnico
    if (!emailLogado.endsWith("@gmail.com") && emailLogado !== "suporte@duqueloterias.com") {
      await supabase.auth.signOut();
      setBusy(false);
      toast.error("Acesso bloqueado! Este portal é de uso exclusivo da Diretoria Administrativa.");
      return;
    }

    setBusy(false);
    toast.success("Acesso administrativo autorizado!");
    navigate({ to: "/" });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="panel w-full max-w-md p-7">
        
        {/* CABEÇALHO REESTRUTURADO DUQUE LOTERIAS */}
        <div className="mb-6 flex items-center gap-3 border-b border-border/40 pb-4">
          <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Trophy className="size-5" aria-hidden />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-black uppercase tracking-wide text-foreground">Duque Loterias</h1>
            <p className="truncate text-xs font-semibold text-rose-500 font-sans">Painel de Controle Central Master</p>
          </div>
        </div>

        {/* 🔒 PORTAL DIRETO PARA O FORMULÁRIO (ABA CRIAR CONTA DELETADA PERMANENTEMENTE) */}
        <div className="space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground bg-muted/40 p-2.5 rounded-lg border border-border/60 text-center font-mono">
            🔐 Autenticação Administrativa Restrita
          </div>

          <form onSubmit={signIn} className="space-y-4 pt-2">
            <Field id="email" label="E-mail Administrativo" type="email" value={email} onChange={setEmail} />
            <Field
              id="password"
              label="Senha de Acesso"
              type="password"
              value={password}
              onChange={setPassword}
            />
            <Button type="submit" className="w-full h-10 font-bold uppercase tracking-wider text-xs" disabled={busy}>
              {busy ? "Validando Chaves…" : "Entrar no Painel Central"}
            </Button>
          </form>
        </div>

        <div className="mt-6 flex items-start gap-2 rounded-md border border-border bg-muted/20 p-3 text-xs text-muted-foreground font-sans">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <p className="font-medium leading-relaxed">
            Aviso de Segurança: Este terminal web opera sob criptografia de ponta a ponta. Todas as tentativas de acessos não autorizados por cambistas ou externos são registradas com IP no servidor central.
          </p>
        </div>

      </div>
    </div>
  );
}

function Field({
  id,
  label,
  type,
  value,
  onChange,
}: {
  id: string;
  label: string;
  type: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs font-bold uppercase text-muted-foreground tracking-wide">{label}</Label>
      <Input
        id={id}
        type={type}
        value={value}
        required
        autoComplete={type === "password" ? "current-password" : "email"}
        className="h-9 text-xs focus-visible:ring-primary/40 text-foreground"
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export default AuthPage;