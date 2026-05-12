/**
 * AES-256-GCM encryption with PBKDF2 key derivation.
 *
 * Wire format (encrypted blob):
 *   [1 byte crypto version][16 bytes salt][12 bytes IV][ciphertext + 16-byte GCM tag]
 *
 * Crypto version 0x01:
 *   KDF        = PBKDF2-HMAC-SHA256, 600,000 iterations (OWASP 2023+ guidance)
 *   Cipher     = AES-256-GCM
 *   Salt len   = 16 bytes
 *   IV len     = 12 bytes
 *   GCM tag    = 16 bytes (default)
 *
 * The version byte is independent of the outer subtext format version: KDF
 * parameters can evolve without bumping the framing format.
 *
 * All operations use the Web Crypto API (browser + Node.js 20+).
 * Node 18 lacks `globalThis.crypto` and is no longer supported.
 */

import { SubtextError } from "./error.js";

const CRYPTO_VERSION = 0x01;
const PBKDF2_ITERATIONS = 600_000;
const SALT_LEN = 16;
const IV_LEN = 12;
const GCM_TAG_LEN = 16;

async function deriveKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
): Promise<CryptoKey> {
  const raw = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations, hash: "SHA-256" },
    raw,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encrypt(
  data: Uint8Array,
  passphrase: string,
): Promise<Uint8Array> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LEN));
  const iv = crypto.getRandomValues(new Uint8Array(IV_LEN));
  const key = await deriveKey(passphrase, salt, PBKDF2_ITERATIONS);
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data as BufferSource),
  );
  const out = new Uint8Array(1 + SALT_LEN + IV_LEN + ct.length);
  out[0] = CRYPTO_VERSION;
  out.set(salt, 1);
  out.set(iv, 1 + SALT_LEN);
  out.set(ct, 1 + SALT_LEN + IV_LEN);
  return out;
}

export async function decrypt(
  data: Uint8Array,
  passphrase: string,
): Promise<Uint8Array> {
  if (data.length < 1 + SALT_LEN + IV_LEN + GCM_TAG_LEN) {
    throw new SubtextError("CORRUPT_PAYLOAD", "subtext: encrypted payload too short");
  }
  const version = data[0]!;
  if (version !== CRYPTO_VERSION) {
    throw new SubtextError(
      "UNSUPPORTED_VERSION",
      `subtext: unsupported crypto version 0x${version
        .toString(16)
        .padStart(2, "0")}`,
    );
  }
  const salt = data.subarray(1, 1 + SALT_LEN);
  const iv = data.subarray(1 + SALT_LEN, 1 + SALT_LEN + IV_LEN);
  const ct = data.subarray(1 + SALT_LEN + IV_LEN);
  const key = await deriveKey(passphrase, salt, PBKDF2_ITERATIONS);
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: iv as BufferSource },
        key,
        ct as BufferSource,
      ),
    );
  } catch {
    throw new SubtextError(
      "DECRYPT_FAILED",
      "subtext: decryption failed (wrong passphrase or corrupt data)",
    );
  }
}
