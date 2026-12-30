import test from "node:test";
import assert from "node:assert/strict";
import { isAdminRole, isStaffRole } from "../src/lib/roles.ts";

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
