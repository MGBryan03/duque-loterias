import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { effectiveRoles, isAdminRole, isStaffRole, type AppRole } from "@/lib/roles";

interface AuthState {
  session: Session | null;
  user: User | null;
  roles: AppRole[];
  /** true até a sessão real e os papéis serem resolvidos no servidor. */
  loading: boolean;
  isAdmin: boolean;
  isStaff: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

/**
 * Sessão real do Supabase Auth. Não existe usuario/sessão fictícios:
 * sem login valido, `session` é null e as telas do portal ficam bloqueadas.
 * Os papéis vêm da tabela `user_roles` (RLS no servidor é a autoridade;
 * o frontend apenas reflete o que o servidor devolveu).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);
  const requestRef = useRef(0);

  useEffect(() => {
    let active = true;

    async function applySession(next: Session | null) {
      const requestId = ++requestRef.current;
      if (!next) {
        if (active && requestId === requestRef.current) {
          setSession(null);
          setRoles([]);
          setLoading(false);
        }
        return;
      }
      // Mantém `loading` até os papéis chegarem: nenhuma tela libera
      // com sessão mas sem permissão confirmada pelo servidor.
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", next.user.id);
      if (!active || requestId !== requestRef.current) return;
      setSession(next);
      // Falha ao ler papéis = nenhum papel vindo do banco (fail-closed).
      // Admin só para o e-mail da allowlist do ambiente, confirmado;
      // linha ADMIN de outro e-mail é ignorada (servidor/RLS manda).
      // Erro ao ler user_roles não anula a allowlist do ambiente: a
      // interface abre para o admin configurado e o RLS do servidor
      // decide cada query. Sem allowlist, continua fail-closed.
      setRoles(
        effectiveRoles(
          error ? [] : (data ?? []).map((r) => r.role as AppRole),
          next.user.email,
          Boolean(next.user.email_confirmed_at),
        ),
      );
      setLoading(false);
    }

    supabase.auth
      .getSession()
      .then(({ data }) => applySession(data.session))
      .catch(() => applySession(null));

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      void applySession(next);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthState>(() => {
    const isAdmin = isAdminRole(roles);
    const isStaff = isStaffRole(roles);
    return {
      session,
      user: session?.user ?? null,
      roles,
      loading,
      isAdmin,
      isStaff,
      signOut: async () => {
        await supabase.auth.signOut();
        setSession(null);
        setRoles([]);
      },
    };
  }, [session, roles, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth precisa estar dentro de AuthProvider");
  return ctx;
}
