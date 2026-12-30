/** Papéis definidos no schema existente (enum `app_role` / tabela `user_roles`). */
export type AppRole = "SUPER_ADMIN" | "ADMIN" | "OPERATOR" | "RETAILER" | "AUDITOR" | "USER";

export const ADMIN_ROLES: readonly AppRole[] = ["SUPER_ADMIN", "ADMIN"];
/** Papéis com acesso ao portal administrativo web. RETAILER/USER não entram. */
export const STAFF_ROLES: readonly AppRole[] = ["SUPER_ADMIN", "ADMIN", "OPERATOR", "AUDITOR"];

/**
 * Único e-mail administrador DESTE ambiente (allowlist configurável).
 *
 * Desenvolvimento/teste usa a conta de suporte simulando o cliente;
 * produção usa o e-mail próprio do cliente. O valor vem de
 * `VITE_SOLE_ADMIN_EMAIL` e precisa ser o mesmo configurado no banco
 * (`set_sole_admin_email`) e no backend Go (`SOLE_ADMIN_EMAIL`).
 * Sem a variável, ninguém é admin na interface (fail-closed) — e o
 * servidor/RLS continua sendo a autoridade, nunca esta constante.
 */
export const SOLE_ADMIN_EMAIL = normalizeEmail(
  (import.meta.env?.["VITE_SOLE_ADMIN_EMAIL"] as string | undefined) ?? "",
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
