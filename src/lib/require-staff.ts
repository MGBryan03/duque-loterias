import { redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { effectiveRoles, isStaffRole, type AppRole } from "@/lib/roles";

/**
 * Guard de rota do portal administrativo (beforeLoad).
 *
 * No cliente, exige sessão real do Supabase e papel de equipe
 * (`user_roles`) antes de a rota carregar — sem sessão ou sem permissão,
 * redireciona para /auth e nenhuma query da tela é disparada.
 * No servidor (SSR) a sessão vive no navegador, então o guard não decide:
 * o AppShell renderiza apenas "Carregando sessão…" até o cliente resolver,
 * e RLS/RPCs no servidor continuam sendo a autoridade de permissão.
 */
export async function requireStaff(): Promise<void> {
  if (typeof window === "undefined") return;

  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session) throw redirect({ to: "/auth" });

  const { data: rows, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", session.user.id);
  // Idem AuthProvider: falha em user_roles não anula a allowlist do
  // ambiente; RLS/RPCs no servidor seguem sendo a autoridade.
  const roles = effectiveRoles(
    error ? [] : (rows ?? []).map((r) => r.role as AppRole),
    session.user.email,
    Boolean(session.user.email_confirmed_at),
  );
  if (!isStaffRole(roles)) {
    throw redirect({ to: "/auth" });
  }
}
