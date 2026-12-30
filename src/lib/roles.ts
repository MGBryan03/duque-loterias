/** Papéis definidos no schema existente (enum `app_role` / tabela `user_roles`). */
export type AppRole = "SUPER_ADMIN" | "ADMIN" | "OPERATOR" | "RETAILER" | "AUDITOR" | "USER";

export const ADMIN_ROLES: readonly AppRole[] = ["SUPER_ADMIN", "ADMIN"];
/** Papéis com acesso ao portal administrativo web. RETAILER/USER não entram. */
export const STAFF_ROLES: readonly AppRole[] = ["SUPER_ADMIN", "ADMIN", "OPERATOR", "AUDITOR"];

/**
 * Conta que simula o cliente SOMENTE no servidor de desenvolvimento
 * (`vite dev`, `import.meta.env.DEV`). Ela nunca é o padrão de um build
 * de produção/preview: lá, sem `VITE_SOLE_ADMIN_EMAIL`, ninguém é admin
 * na interface (fail-closed).
 */
export const DEV_SOLE_ADMIN_EMAIL = "suporte@duqueloterias.com";

/**
 * Único e-mail administrador DESTE ambiente (allowlist configurável).
 * `VITE_SOLE_ADMIN_EMAIL` sempre vence quando definida; o padrão acima
 * só preenche a ausência em desenvolvimento local, para o portal abrir
 * sem depender de `.env` esquecido. O mesmo e-mail precisa estar no
 * banco (seed dev / `set_sole_admin_email`) e no backend Go
 * (`SOLE_ADMIN_EMAIL`) — servidor/RLS continua sendo a autoridade.
 */
export function resolveSoleAdminEmail(
  configured: string | null | undefined,
  isDev: boolean,
): string {
  return normalizeEmail(configured) || (isDev ? DEV_SOLE_ADMIN_EMAIL : "");
}

export const SOLE_ADMIN_EMAIL = resolveSoleAdminEmail(
  import.meta.env?.["VITE_SOLE_ADMIN_EMAIL"] as string | undefined,
  Boolean(import.meta.env?.DEV),
);

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

export function isSoleAdminEmail(
  email: string | null | undefined,
  configured: string = SOLE_ADMIN_EMAIL,
): boolean {
  const expected = normalizeEmail(configured);
  return expected !== "" && normalizeEmail(email) === expected;
}

/**
 * Papéis efetivos para a interface: linha antiga de ADMIN/SUPER_ADMIN de
 * qualquer outro e-mail é ignorada; o e-mail da allowlist com e-mail
 * confirmado tem todas as funções, mesmo se a linha ainda não chegou.
 */
export function effectiveRoles(
  roles: readonly AppRole[],
  email: string | null | undefined,
  emailConfirmed = true,
  configured: string = SOLE_ADMIN_EMAIL,
): AppRole[] {
  const withoutAdmin = roles.filter((role) => !ADMIN_ROLES.includes(role));
  if (emailConfirmed && isSoleAdminEmail(email, configured)) {
    return [...ADMIN_ROLES, ...withoutAdmin];
  }
  return withoutAdmin;
}

export function isAdminRole(roles: readonly AppRole[]): boolean {
  return roles.some((role) => ADMIN_ROLES.includes(role));
}

export function isStaffRole(roles: readonly AppRole[]): boolean {
  return roles.some((role) => STAFF_ROLES.includes(role));
}
