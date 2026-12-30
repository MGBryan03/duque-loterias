import { createFileRoute } from "@tanstack/react-router";
import { BlockedRoute } from "@/components/BlockedRoute";

// Rota operacional retirada do portal administrativo web.
// O arquivo é mantido apenas para responder com página bloqueada;
// nenhuma emissão de bilhete acontece aqui.
export const Route = createFileRoute("/pdv")({
  head: () => ({
    meta: [{ title: "PDV indisponível — Duque Loterias" }],
  }),
  component: () => (
    <BlockedRoute
      title="PDV indisponível neste portal"
      description="A emissão de bilhetes não é feita pelo portal administrativo web. Esta rota foi desativada."
    />
  ),
});
