import { test } from "node:test";
import assert from "node:assert/strict";
import { encrypt, decrypt, SubtextError } from "../dist/index.js";

const enc = new TextEncoder();

test("encrypt/decrypt round-trip", async () => {
  const data = enc.encode("hello secret");
  const ct = await encrypt(data, "passphrase");
  const pt = await decrypt(ct, "passphrase");
  assert.deepEqual(Array.from(pt), Array.from(data));
});

test("wrong passphrase throws DECRYPT_FAILED", async () => {
  const ct = await encrypt(enc.encode("x"), "right");
  await assert.rejects(
    () => decrypt(ct, "wrong"),
    (e) => e instanceof SubtextError && e.code === "DECRYPT_FAILED",
  );
});

test("tampered ciphertext throws DECRYPT_FAILED", async () => {
  const ct = await encrypt(enc.encode("x"), "pw");
  ct[ct.length - 1] ^= 0x01; // flip last bit (in GCM tag area)
  await assert.rejects(
    () => decrypt(ct, "pw"),
    (e) => e instanceof SubtextError && e.code === "DECRYPT_FAILED",
  );
});

test("blob too short throws CORRUPT_PAYLOAD", async () => {
  await assert.rejects(
    () => decrypt(new Uint8Array([0x01, 0x02, 0x03]), "pw"),
    (e) => e instanceof SubtextError && e.code === "CORRUPT_PAYLOAD",
  );
});

test("unsupported crypto version throws UNSUPPORTED_VERSION", async () => {
  const ct = await encrypt(enc.encode("x"), "pw");
  ct[0] = 0xff; // bogus version
  await assert.rejects(
    () => decrypt(ct, "pw"),
    (e) => e instanceof SubtextError && e.code === "UNSUPPORTED_VERSION",
  );
});

test("ciphertext starts with version 0x01", async () => {
  const ct = await encrypt(enc.encode("x"), "pw");
  assert.equal(ct[0], 0x01);
});

test("two encryptions of same plaintext differ (random salt+IV)", async () => {
  const data = enc.encode("same");
  const a = await encrypt(data, "pw");
  const b = await encrypt(data, "pw");
  assert.notDeepEqual(Array.from(a), Array.from(b));
});
