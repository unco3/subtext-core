import { test } from "node:test";
import assert from "node:assert/strict";
import { encode, decode, SubtextError } from "../dist/index.js";

test("string round-trip", async () => {
  const text = await encode("hello", "c");
  assert.equal(await decode(text), "hello");
});

test("object round-trip", async () => {
  const data = { name: "田中花子", score: 42 };
  const text = await encode(data, "(=･ω･=)");
  assert.deepEqual(await decode(text), data);
});

test("Uint8Array round-trip", async () => {
  const data = new Uint8Array([0, 1, 2, 254, 255]);
  const text = await encode(data, "x");
  const out = await decode(text);
  assert.ok(out instanceof Uint8Array);
  assert.deepEqual(Array.from(out), Array.from(data));
});

test("compress option round-trip", async () => {
  const data = "a".repeat(500);
  const text = await encode(data, "z", { compress: true });
  assert.equal(await decode(text), data);
});

test("encrypt option round-trip", async () => {
  const data = { secret: "x" };
  const text = await encode(data, "c", { passphrase: "pw" });
  assert.deepEqual(await decode(text, { passphrase: "pw" }), data);
});

test("compress + encrypt round-trip", async () => {
  const data = "a".repeat(500);
  const text = await encode(data, "c", { compress: true, passphrase: "pw" });
  assert.equal(await decode(text, { passphrase: "pw" }), data);
});

test("cover starting with FE0F emoji round-trips (the bug case)", async () => {
  const data = { name: "田中花子", score: 42 };
  const text = await encode(data, "❤️hi");
  assert.deepEqual(await decode(text), data);
});

test("cover with ZWJ family + flag + Japanese round-trips", async () => {
  const data = "payload";
  const text = await encode(data, "🌸🇯🇵👨‍👩‍👧‍👦end");
  assert.equal(await decode(text), data);
});

test("decode throws NO_PAYLOAD on plain text", async () => {
  await assert.rejects(
    () => decode("just plain text"),
    (e) => e instanceof SubtextError && e.code === "NO_PAYLOAD",
  );
});

test("decode throws PASSPHRASE_REQUIRED when encrypted but no passphrase", async () => {
  const text = await encode("secret", "c", { passphrase: "pw" });
  await assert.rejects(
    () => decode(text),
    (e) => e instanceof SubtextError && e.code === "PASSPHRASE_REQUIRED",
  );
});

test("decode throws DECRYPT_FAILED on wrong passphrase", async () => {
  const text = await encode("secret", "c", { passphrase: "right" });
  await assert.rejects(
    () => decode(text, { passphrase: "wrong" }),
    (e) => e instanceof SubtextError && e.code === "DECRYPT_FAILED",
  );
});

test("decode throws UNSUPPORTED_VERSION on future format version", async () => {
  // Build a frame manually with version=0x99 and verify decode rejects it.
  // magic + length(2) + version + flags + minimal serialized: type=string, ""
  const { vsEncode, embed } = await import("../dist/index.js");
  const inner = new Uint8Array([0x99, 0x00, 0x01, 0x00]); // version=0x99, flags=0, body = [type=string, empty]
  const frame = new Uint8Array(2 + 4 + inner.length);
  frame[0] = 0xab; frame[1] = 0xcd;
  new DataView(frame.buffer).setUint32(2, inner.length, false);
  frame.set(inner, 6);
  const text = embed(frame, "c");
  await assert.rejects(
    () => decode(text),
    (e) => e instanceof SubtextError && e.code === "UNSUPPORTED_VERSION",
  );
});

test("decode throws UNKNOWN_FLAGS when reserved bits are set", async () => {
  const { embed } = await import("../dist/index.js");
  const inner = new Uint8Array([0x01, 0x80, 0x01, 0x00]); // version=1, flags=0x80, body=[string, empty]
  const frame = new Uint8Array(2 + 4 + inner.length);
  frame[0] = 0xab; frame[1] = 0xcd;
  new DataView(frame.buffer).setUint32(2, inner.length, false);
  frame.set(inner, 6);
  const text = embed(frame, "c");
  await assert.rejects(
    () => decode(text),
    (e) => e instanceof SubtextError && e.code === "UNKNOWN_FLAGS",
  );
});

test("magic search recovers when incidental VS precedes payload", async () => {
  // The cover "❤️hi" puts FE0F (= byte 0x0F) immediately before the payload.
  // The magic search must skip that lone byte and locate the real magic.
  const data = "ok";
  const text = await encode(data, "❤️hi");
  assert.equal(await decode(text), data);
});

test("error has SubtextError name", async () => {
  try {
    await decode("nothing");
    assert.fail("expected throw");
  } catch (e) {
    assert.equal(e.name, "SubtextError");
  }
});
