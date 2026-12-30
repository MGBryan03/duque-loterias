import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Trophy, ShieldCheck, ShieldAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Acesso administrativo — Duque Loterias" },
      {
        name: "description",
        content: "Entre no portal administrativo da Duque Loterias com sua conta autorizada.",
      },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { session, loading, isStaff, signOut } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  // Sessão válida + papel de equipe (user_roles no servidor) entra no portal.
  // Não há filtro por domínio de e-mail: quem autoriza é o papel no servidor.
  useEffect(() => {
    if (!loading && session && isStaff) navigate({ to: "/" });
  }, [loading, session, isStaff, navigate]);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    setBusy(false);
    if (error) {
      // Mensagem genérica: não revela se o e-mail existe.
      toast.error("E-mail ou senha inválidos.");
      return;
    }
    // O AuthProvider resolve os papéis; o efeito acima navega se houver permissão.
  }

  const denied = !loading && session && !isStaff;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="panel w-full max-w-md p-7">
        <div className="mb-6 flex items-center gap-3 border-b border-border/40 pb-4">
          <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Trophy className="size-5" aria-hidden />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-black uppercase tracking-wide text-foreground">
              Duque Loterias
            </h1>
            <p className="truncate text-xs font-semibold text-muted-foreground">
              Portal administrativo
            </p>
          </div>
        </div>

        {denied ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2 rounded-md border border-border bg-muted/20 p-3 text-sm text-muted-foreground">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
              <p>
                Sua conta está autenticada, mas não tem papel de equipe (SUPER_ADMIN, ADMIN,
                OPERATOR ou AUDITOR) para acessar este portal. Em desenvolvimento, confira se entrou
                com a conta admin dev e se o seed de papéis foi aplicado no Supabase de
                desenvolvimento.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => void signOut()}
            >
              Sair e usar outra conta
            </Button>
          </div>
        ) : (
          <form onSubmit={signIn} className="space-y-4">
            <Field id="email" label="E-mail" type="email" value={email} onChange={setEmail} />
            <Field
              id="password"
              label="Senha"
              type="password"
              value={password}
              onChange={setPassword}
            />
            <Button type="submit" className="w-full" disabled={busy || loading}>
              {busy ? "Validando…" : "Entrar"}
            </Button>
          </form>
        )}

        <div className="mt-6 flex items-start gap-2 rounded-md border border-border bg-muted/20 p-3 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <p>Acesso restrito a contas autorizadas. Não compartilhe suas credenciais.</p>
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
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        value={value}
        required
        autoComplete={type === "password" ? "current-password" : "email"}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export default AuthPage;
