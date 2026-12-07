import assert from "node:assert/strict";
import { test } from "node:test";
import { matchesTextSearch } from "../src/lib/search.ts";
import { submissionKey, finishSubmission } from "../src/lib/submission.ts";

test("room search matches uppercase, lowercase, numeric and full-width room numbers", () => {
  for (const query of ["QCV35U9A", "qcv35u9a", " qCv35U9a ", "ＱＣＶ３５Ｕ９Ａ"]) {
    assert.equal(matchesTextSearch(query, ["QCV35U9A", "SH-EXAMPLE", null]), true);
  }
  assert.equal(matchesTextSearch("305", ["305", undefined]), true);
  assert.equal(matchesTextSearch("306", ["305"]), false);
});
test("search matches Korean names, staff and English product descriptions", () => {
  assert.equal(matchesTextSearch("수건", ["수건 추가"]), true);
  assert.equal(matchesTextSearch("americano", ["AMERICANO"]), true);
  assert.equal(matchesTextSearch("STAFF", [null, "Hotel Staff"]), true);
  assert.equal(matchesTextSearch(" ", [undefined]), true);
});
test("ambiguous network failure and module reload reuse the pending request key", async () => {
  const values = new Map();
  globalThis.sessionStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
  const payload = {orderType:"FOOD",items:[{serviceId:1,quantity:2}]};
  const first = submissionKey("cart:1:FOOD", payload);
  assert.equal(submissionKey("cart:1:FOOD", payload), first);
  const reloaded = await import(`../src/lib/submission.ts?reload=1`);
  assert.equal(reloaded.submissionKey("cart:1:FOOD", payload), first);
  assert.notEqual(submissionKey("cart:2:FOOD", payload), first);
  assert.notEqual(submissionKey("cart:1:AMENITY", payload), first);
  finishSubmission("cart:1:FOOD");
  assert.notEqual(submissionKey("cart:1:FOOD", payload), first);
  const changed = submissionKey("cart:1:FOOD", {...payload,memo:"변경"});
  assert.notEqual(changed, first);
  values.set("hotel-submission:cart:1:FOOD", "invalid json");
  assert.doesNotThrow(() => submissionKey("cart:1:FOOD", payload));
});
