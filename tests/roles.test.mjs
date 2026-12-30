import test from "node:test";
import assert from "node:assert/strict";
import {
  DEV_SOLE_ADMIN_EMAIL,
  effectiveRoles,
  isAdminRole,
  isSoleAdminEmail,
  isStaffRole,
  resolveSoleAdminEmail,
} from "../src/lib/roles.ts";

const DEV_ADMIN = "suporte@duqueloterias.com";

test("portal administrativo exige papel de equipe", () => {
  assert.equal(isStaffRole([]), false);
  assert.equal(isStaffRole(["USER"]), false);
  assert.equal(isStaffRole(["RETAILER"]), false);
  assert.equal(isStaffRole(["AUDITOR"]), true);
  assert.equal(isStaffRole(["OPERATOR"]), true);
});

test("configuração sensível exige admin", () => {
  assert.equal(isAdminRole(["OPERATOR"]), false);
  assert.equal(isAdminRole(["AUDITOR"]), false);
  assert.equal(isAdminRole(["ADMIN"]), true);
  assert.equal(isAdminRole(["SUPER_ADMIN"]), true);
});

test("allowlist é configurável por ambiente e fail-closed sem valor", () => {
  assert.equal(isSoleAdminEmail(" Suporte@DuqueLoterias.com ", DEV_ADMIN), true);
  assert.equal(isSoleAdminEmail("cliente@empresa.com.br", DEV_ADMIN), false);
  assert.equal(isSoleAdminEmail(DEV_ADMIN, ""), false);
  assert.equal(isSoleAdminEmail(null, DEV_ADMIN), false);
  // Produção troca o valor configurado; o e-mail de dev deixa de ser admin.
  assert.equal(isSoleAdminEmail("cliente@empresa.com.br", "cliente@empresa.com.br"), true);
  assert.equal(isSoleAdminEmail(DEV_ADMIN, "cliente@empresa.com.br"), false);
});

test("só o e-mail da allowlist confirmado tem todas as funções", () => {
  assert.deepEqual(effectiveRoles([], DEV_ADMIN, true, DEV_ADMIN), ["SUPER_ADMIN", "ADMIN"]);
  assert.deepEqual(effectiveRoles(["OPERATOR"], DEV_ADMIN, true, DEV_ADMIN), [
    "SUPER_ADMIN",
    "ADMIN",
    "OPERATOR",
  ]);
  // E-mail ainda não confirmado não exerce admin.
  assert.deepEqual(effectiveRoles(["SUPER_ADMIN"], DEV_ADMIN, false, DEV_ADMIN), []);
});

test("linha ADMIN de outro e-mail é ignorada", () => {
  assert.deepEqual(
    effectiveRoles(["SUPER_ADMIN", "ADMIN", "OPERATOR"], "outro@empresa.com", true, DEV_ADMIN),
    ["OPERATOR"],
  );
  assert.equal(isAdminRole(effectiveRoles(["ADMIN"], "outro@empresa.com", true, DEV_ADMIN)), false);
});

test("dev sem VITE_SOLE_ADMIN_EMAIL usa a conta suporte; produção não", () => {
  assert.equal(resolveSoleAdminEmail("", true), DEV_SOLE_ADMIN_EMAIL);
  assert.equal(resolveSoleAdminEmail(undefined, true), "suporte@duqueloterias.com");
  assert.equal(resolveSoleAdminEmail("", false), "");
  assert.equal(resolveSoleAdminEmail(undefined, false), "");
  // Variável explícita sempre vence, inclusive em dev.
  assert.equal(resolveSoleAdminEmail(" Cliente@Empresa.com.br ", true), "cliente@empresa.com.br");
  assert.equal(
    isStaffRole(effectiveRoles([], DEV_SOLE_ADMIN_EMAIL, true, resolveSoleAdminEmail("", true))),
    true,
  );
});
