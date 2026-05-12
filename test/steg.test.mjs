import { test } from "node:test";
import assert from "node:assert/strict";
import { embed, extract, SubtextError } from "../dist/index.js";

const seg = new Intl.Segmenter();

function isVS(cp) {
  return (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef);
}

/** Verify result = first_grapheme(cover) + (only VS chars) + cover.slice(...). */
function assertStructure(result, cover) {
  const head = seg.segment(cover).containing(0).segment;
  const rest = cover.slice(head.length);
  assert.ok(result.startsWith(head), `result should start with ${JSON.stringify(head)}`);
  assert.ok(result.endsWith(rest), `result should end with ${JSON.stringify(rest)}`);
  const middle = result.slice(head.length, result.length - rest.length);
  for (const ch of middle) {
    assert.ok(
      isVS(ch.codePointAt(0)),
      `middle region must be VS only, got U+${ch.codePointAt(0).toString(16)}`,
    );
  }
}

test("embed + extract round-trip", () => {
  const payload = new Uint8Array([1, 2, 3, 4, 5]);
  const text = embed(payload, "(=･ω･=)");
  assert.deepEqual(Array.from(extract(text)), Array.from(payload));
});

test("embed throws EMPTY_COVER on empty cover", () => {
  assert.throws(
    () => embed(new Uint8Array([1]), ""),
    (e) => e instanceof SubtextError && e.code === "EMPTY_COVER",
  );
});

test("ZWJ family emoji at start preserves cluster", () => {
  const result = embed(new Uint8Array([1, 2, 3]), "👨‍👩‍👧‍👦x");
  assertStructure(result, "👨‍👩‍👧‍👦x");
});

test("regional indicator flag preserves cluster", () => {
  const result = embed(new Uint8Array([1, 2, 3]), "🇯🇵こんにちは");
  assertStructure(result, "🇯🇵こんにちは");
});

test("NFD combining accent preserves cluster", () => {
  const result = embed(new Uint8Array([1, 2, 3]), "école");
  assertStructure(result, "école");
});

test("NFD Japanese (か + ゛) preserves cluster", () => {
  const result = embed(new Uint8Array([1, 2, 3]), "がっこう");
  assertStructure(result, "がっこう");
});

test("FE0F emoji at start preserves cluster", () => {
  const result = embed(new Uint8Array([1, 2, 3]), "❤️hi");
  assertStructure(result, "❤️hi");
});

test("single-grapheme cover works", () => {
  const result = embed(new Uint8Array([1]), "🌸");
  assertStructure(result, "🌸");
});
