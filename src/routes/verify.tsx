import { createFileRoute } from "@tanstack/react-router";
import { BlockedRoute } from "@/components/BlockedRoute";

// Rota operacional retirada do portal administrativo web.
// O arquivo é mantido apenas para responder com página bloqueada;
// nenhuma consulta de bilhete acontece aqui.
export const Route = createFileRoute("/verify")({
  head: () => ({
    meta: [{ title: "Verificação indisponível — Duque Loterias" }],
  }),
  component: () => (
    <BlockedRoute
      title="Verificação indisponível neste portal"
      description="A consulta de bilhetes não é feita pelo portal administrativo web. Esta rota foi desativada."
    />
  ),
});
