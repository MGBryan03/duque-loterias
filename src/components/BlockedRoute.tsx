import { Link } from "@tanstack/react-router";
import { ShieldOff, Trophy } from "lucide-react";

/**
 * Página exibida no lugar de rotas operacionais retiradas do portal
 * administrativo web. Nenhuma operação é executada aqui.
 */
export function BlockedRoute({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="panel w-full max-w-md p-7 text-center">
        <div className="mx-auto mb-4 grid size-10 place-items-center rounded-lg bg-primary text-primary-foreground">
          <Trophy className="size-5" aria-hidden />
        </div>
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Duque Loterias
        </p>
        <h1 className="mt-2 flex items-center justify-center gap-2 text-lg font-semibold">
          <ShieldOff className="size-5 text-destructive" aria-hidden />
          {title}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
        <p className="mt-6 text-sm">
          <Link to="/auth" className="underline underline-offset-4 hover:text-foreground">
            Ir para o acesso administrativo
          </Link>
        </p>
      </div>
    </div>
  );
}
