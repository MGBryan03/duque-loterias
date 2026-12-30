/** Papéis definidos no schema existente (enum `app_role` / tabela `user_roles`). */
export type AppRole = "SUPER_ADMIN" | "ADMIN" | "OPERATOR" | "RETAILER" | "AUDITOR" | "USER";

export const ADMIN_ROLES: readonly AppRole[] = ["SUPER_ADMIN", "ADMIN"];
/** Papéis com acesso ao portal administrativo web. RETAILER/USER não entram. */
export const STAFF_ROLES: readonly AppRole[] = ["SUPER_ADMIN", "ADMIN", "OPERATOR", "AUDITOR"];

export function isAdminRole(roles: readonly AppRole[]): boolean {
  return roles.some((role) => ADMIN_ROLES.includes(role));
}

export function isStaffRole(roles: readonly AppRole[]): boolean {
  return roles.some((role) => STAFF_ROLES.includes(role));
}
