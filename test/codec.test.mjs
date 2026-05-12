import { test } from "node:test";
import assert from "node:assert/strict";
import { vsEncode, vsDecode } from "../dist/index.js";

test("byte ↔ VS round-trip for all 256 byte values", () => {
  const bytes = new Uint8Array(256);
  for (let i = 0; i < 256; i++) bytes[i] = i;
  const encoded = vsEncode(bytes);
  const decoded = vsDecode(encoded);
  assert.equal(decoded.length, 256);
  for (let i = 0; i < 256; i++) assert.equal(decoded[i], i);
});

test("byte 0x00 maps to U+FE00", () => {
  assert.equal(vsEncode(new Uint8Array([0x00])).codePointAt(0), 0xfe00);
});

test("byte 0x0F maps to U+FE0F", () => {
  assert.equal(vsEncode(new Uint8Array([0x0f])).codePointAt(0), 0xfe0f);
});

test("byte 0x10 maps to U+E0100", () => {
  assert.equal(vsEncode(new Uint8Array([0x10])).codePointAt(0), 0xe0100);
});

test("byte 0xFF maps to U+E01EF", () => {
  assert.equal(vsEncode(new Uint8Array([0xff])).codePointAt(0), 0xe01ef);
});

test("vsDecode skips non-VS characters", () => {
  const mixed = "a" + vsEncode(new Uint8Array([1, 2, 3])) + "b";
  const decoded = vsDecode(mixed);
  assert.deepEqual(Array.from(decoded), [1, 2, 3]);
});

test("vsDecode returns empty for plain text", () => {
  assert.equal(vsDecode("hello world").length, 0);
});

test("vsEncode of empty array returns empty string", () => {
  assert.equal(vsEncode(new Uint8Array([])), "");
});

test("vsDecode preserves order of incidental and payload VS chars", () => {
  // FE0F (incidental) + payload bytes 1,2,3 → decoded as [0x0F, 1, 2, 3]
  const text = "\u{FE0F}" + vsEncode(new Uint8Array([1, 2, 3]));
  const decoded = vsDecode(text);
  assert.deepEqual(Array.from(decoded), [0x0f, 1, 2, 3]);
});
