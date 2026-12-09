import test from "node:test";
import assert from "node:assert/strict";
import { registerActions } from "./site-actions.mjs";
import { verify, guard } from "../index.mjs";

test("example registers one local read and returns a verified honest null", async () => {
  const registered = [];
  registerActions({ register(definition) { registered.push(definition); } });
  assert.equal(registered.length, 1);
  const action = registered[0];
  assert.equal(action.name, "example_missing_gauge");
  assert.equal(action.effect, "read");
  assert.equal(action.availability, "local-only");
  assert.equal(action.callerOrigins, undefined);
  assert.deepEqual(action.inputSchema.properties, {});
  const receipt = JSON.parse(await action.execute());
  assert.equal((await verify(receipt)).reason, "GAUGE_NOT_CLEARED");
  const result = await guard(receipt);
  assert.equal(result.status, "UNKNOWN");
  assert.equal(result.all_clear, false);
  assert.equal(result.authority, false);
});
