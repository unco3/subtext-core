import { test } from "node:test";
import assert from "node:assert/strict";
import { serialize, deserialize, SubtextError } from "../dist/index.js";

function roundtrip(input) {
  return deserialize(serialize(input));
}

test("string round-trip (ASCII)", () => {
  assert.equal(roundtrip("hello"), "hello");
});

test("string round-trip (Japanese)", () => {
  assert.equal(roundtrip("田中花子"), "田中花子");
});

test("string round-trip (emoji + ZWJ)", () => {
  assert.equal(roundtrip("👨‍👩‍👧‍👦🇯🇵"), "👨‍👩‍👧‍👦🇯🇵");
});

test("Uint8Array round-trip", () => {
  const input = new Uint8Array([0, 1, 2, 254, 255]);
  const out = roundtrip(input);
  assert.ok(out instanceof Uint8Array);
  assert.deepEqual(Array.from(out), Array.from(input));
});

test("object round-trip", () => {
  const input = { a: 1, b: "two", c: [3, 4], d: { nested: true } };
  assert.deepEqual(roundtrip(input), input);
});

test("array round-trip", () => {
  assert.deepEqual(roundtrip([1, 2, 3]), [1, 2, 3]);
});

test("number round-trip", () => {
  assert.equal(roundtrip(42), 42);
  assert.equal(roundtrip(-0.5), -0.5);
});

test("boolean round-trip", () => {
  assert.equal(roundtrip(true), true);
  assert.equal(roundtrip(false), false);
});

test("null round-trip", () => {
  assert.equal(roundtrip(null), null);
});

test("type tag distinguishes Uint8Array from string with same bytes", () => {
  const bytes = new TextEncoder().encode("hi");
  const out = deserialize(serialize(bytes));
  assert.ok(out instanceof Uint8Array, "expected Uint8Array, not string");
});

test("deserialize throws EMPTY_PAYLOAD on empty input", () => {
  assert.throws(
    () => deserialize(new Uint8Array([])),
    (e) => e instanceof SubtextError && e.code === "EMPTY_PAYLOAD",
  );
});

test("deserialize throws INVALID_TYPE_TAG on unknown tag", () => {
  assert.throws(
    () => deserialize(new Uint8Array([0xff, 0x00])),
    (e) => e instanceof SubtextError && e.code === "INVALID_TYPE_TAG",
  );
});
