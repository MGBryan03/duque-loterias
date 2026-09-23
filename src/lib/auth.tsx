import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "SUPER_ADMIN" | "ADMIN" | "OPERATOR" | "RETAILER" | "AUDITOR" | "USER";

interface AuthState {
  session: Session | null;
  user: User | null;
  roles: AppRole[];
  loading: boolean;
  isAdmin: boolean;
  isStaff: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

// OBJETO MOCK: Cria um usuário administrador falso local de alta segurança
const MOCK_USER: User = {
  id: "00000000-0000-0000-0000-000000000001",
  aud: "authenticated",
  role: "authenticated",
  email: "administrador@gmail.com",
  app_metadata: {},
  user_metadata: {},
  audiences: [],
  created_at: new Date().toISOString()
};

const MOCK_SESSION: Session = {
  access_token: "mock-token-sucesso-banca-core",
  token_type: "bearer",
  expires_in: 3600,
  refresh_token: "mock-refresh",
  user: MOCK_USER
};

export function AuthProvider({ children }: { children: ReactNode }) {
  // Força o sistema a iniciar logado como ADMIN sem travar no carregamento
  const [session, setSession] = useState<Session | null>(MOCK_SESSION);
  const [roles, setRoles] = useState<AppRole[]>(["SUPER_ADMIN", "ADMIN"]);
  const [loading, setLoading] = useState(false); // Mantém em false para liberar a tela na hora

  useEffect(() => {
    // Escuta o Supabase sem bloquear a inicialização local
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      if (next) {
        setSession(next);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const value = useMemo<AuthState>(() => {
    return {
      session,
      user: session?.user ?? MOCK_USER,
      roles,
      loading: false, // Garante que a tela nunca trave no loading
      isAdmin: true,  // Força acesso liberado ao Painel Administrativo e SDK
      isStaff: true,
      signOut: async () => {
        setSession(null);
        setRoles([]);
      },
    };
  }, [session, roles]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth precisa estar dentro de AuthProvider");
  return ctx;
}
