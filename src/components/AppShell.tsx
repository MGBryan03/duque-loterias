import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import {
  Activity,
  ClipboardList,
  Cpu,
  FileSearch,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldAlert,
  Trophy,
  TrendingUp,
  BarChart3,
  Wallet,
  Network,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Navegação do portal administrativo. Rotas operacionais (/pdv, /verify)
// foram retiradas e não aparecem aqui.
const NAV = [
  { to: "/", label: "Painel", Icon: LayoutDashboard, adminOnly: false },
  { to: "/draws", label: "Concursos", Icon: Trophy, adminOnly: false },
  { to: "/terminals", label: "Terminais", Icon: Cpu, adminOnly: false },
  { to: "/tickets", label: "Bilhetes", Icon: ClipboardList, adminOnly: false },
  { to: "/results", label: "Resultados", Icon: Activity, adminOnly: false },
  { to: "/audit", label: "Auditoria", Icon: FileSearch, adminOnly: false },
  { to: "/dashboard-stats", label: "Financeiro", Icon: TrendingUp, adminOnly: false },
  { to: "/financeiro-historico", label: "Histórico de Ganhos", Icon: BarChart3, adminOnly: false },
  { to: "/fechamento-caixa", label: "Fechamento Caixa", Icon: Wallet, adminOnly: false },
  { to: "/recolhes-linhas", label: "Organizar Linhas", Icon: Network, adminOnly: false },
  { to: "/settings", label: "Configurações", Icon: Settings, adminOnly: true },
] as const;

export function AppShell({
  title,
  subtitle,
  actions,
  adminOnly = false,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  /** Quando true, só ADMIN/SUPER_ADMIN veem o conteúdo. */
  adminOnly?: boolean;
  children: ReactNode;
}) {
  const { session, loading, roles, user, isAdmin, isStaff, signOut } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    if (!loading && (!session || !isStaff)) navigate({ to: "/auth" });
  }, [loading, session, isStaff, navigate]);

  // Sem sessão real ou sem papel de equipe: nenhum conteúdo da tela é
  // renderizado (o guard de rota também bloqueia antes do carregamento).
  if (loading || !session || !isStaff) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        {loading ? "Carregando sessão…" : "Acesso restrito. Redirecionando para o login…"}
      </div>
    );
  }

  const nav = NAV.filter((item) => !item.adminOnly || isAdmin);

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
        <div className="flex h-16 items-center gap-2 border-b border-sidebar-border px-5">
          <div className="grid size-8 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
            <Trophy className="size-4" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-sidebar-foreground">Duque Loterias</p>
            <p className="truncate text-[11px] text-muted-foreground">Portal administrativo</p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {nav.map(({ to, label, Icon }) => {
            const active = to === "/" ? pathname === "/" : pathname.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                  active
                    ? "bg-sidebar-accent font-medium text-sidebar-primary"
                    : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <p className="truncate px-2 text-xs text-muted-foreground">{user?.email}</p>
          <p className="truncate px-2 pt-0.5 text-[11px] font-medium text-primary">
            {roles.join(" · ") || "sem papel"}
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="mt-2 w-full justify-start gap-2"
            onClick={() => signOut().then(() => navigate({ to: "/auth" }))}
          >
            <LogOut className="size-4" aria-hidden /> Sair
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-border bg-surface/60 px-5 py-4 sm:flex sm:justify-between">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold">{title}</h1>
            {subtitle ? <p className="truncate text-sm text-muted-foreground">{subtitle}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </header>

        <nav className="flex gap-1 overflow-x-auto border-b border-border bg-sidebar px-3 py-2 lg:hidden">
          {nav.map(({ to, label }) => (
            <Link
              key={to}
              to={to}
              className="whitespace-nowrap rounded-md px-3 py-1.5 text-xs text-sidebar-foreground/75 hover:bg-sidebar-accent"
            >
              {label}
            </Link>
          ))}
        </nav>

        <main className="min-w-0 flex-1 p-4 sm:p-6">
          {adminOnly && !isAdmin ? (
            <div className="panel flex items-start gap-3 p-5">
              <ShieldAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
              <div>
                <p className="text-sm font-medium">Acesso restrito</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Somente ADMIN ou SUPER_ADMIN podem acessar esta tela.
                </p>
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
