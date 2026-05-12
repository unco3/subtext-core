/**
 * subtext-core — public API
 *
 * Encode/decode pipeline:
 *   data
 *     → serialize      (type tag + bytes)
 *     → compress?      (deflate-raw, optional)
 *     → encrypt?       (AES-256-GCM, optional)
 *     → frame          (magic + length + version + flags)
 *     → VS encode      (byte → variation selector)
 *     → embed in cover
 *
 * Decode reverses the pipeline, locating the frame by scanning for the magic
 * marker in the VS byte stream. This is robust against incidental Variation
 * Selectors in the cover text (e.g. emoji U+FE0F).
 *
 * Outer wire format (before VS encoding):
 *   [magic 2B = 0xAB 0xCD][length 4B big-endian][version 1B][flags 1B][body]
 *   length = byte count of (version + flags + body)
 *
 * Flags byte:
 *   bit 0 (0x01): body was compressed
 *   bit 1 (0x02): body was encrypted
 */

import {
  serialize,
  deserialize,
  type Serializable,
  type JSONValue,
} from "./serialize.js";
import { compress, decompress } from "./compress.js";
import { encrypt, decrypt } from "./crypto.js";
import { embed, extract } from "./steg.js";
import { SubtextError, type SubtextErrorCode } from "./error.js";

export type { Serializable, JSONValue, SubtextErrorCode };
export { SubtextError };

export interface EncodeOptions {
  /** Compress payload with deflate-raw before encoding. Default: false */
  compress?: boolean;
  /** Encrypt payload with AES-256-GCM using this passphrase. Default: none */
  passphrase?: string;
}

export interface DecodeOptions {
  /** Passphrase for decryption (required if payload was encrypted). */
  passphrase?: string;
}

const MAGIC_0 = 0xab;
const MAGIC_1 = 0xcd;
const FORMAT_VERSION = 0x01;

const FLAG_COMPRESSED = 0x01;
const FLAG_ENCRYPTED = 0x02;
const KNOWN_FLAGS = FLAG_COMPRESSED | FLAG_ENCRYPTED;

const HEADER_LEN = 2 /* magic */ + 4 /* length */ + 1 /* version */ + 1 /* flags */;

/** Build the framed payload: [magic][length][version][flags][body]. */
function frame(flags: number, body: Uint8Array): Uint8Array {
  const inner = 1 + 1 + body.length; // version + flags + body
  const out = new Uint8Array(2 + 4 + inner);
  const view = new DataView(out.buffer);
  out[0] = MAGIC_0;
  out[1] = MAGIC_1;
  view.setUint32(2, inner, false); // big-endian
  out[6] = FORMAT_VERSION;
  out[7] = flags;
  out.set(body, 8);
  return out;
}

/** Scan for magic and return the body, version, flags. */
function unframe(bytes: Uint8Array): {
  version: number;
  flags: number;
  body: Uint8Array;
} {
  // Search for magic. A failed candidate (truncated or invalid length) is
  // skipped; we continue scanning so that an incidental match before the real
  // payload doesn't abort decoding.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i + HEADER_LEN <= bytes.length; i++) {
    if (bytes[i] !== MAGIC_0 || bytes[i + 1] !== MAGIC_1) continue;
    const inner = view.getUint32(i + 2, false);
    // inner must cover at least version + flags
    if (inner < 2) continue;
    if (i + 6 + inner > bytes.length) continue;
    const version = bytes[i + 6]!;
    const flags = bytes[i + 7]!;
    const body = bytes.subarray(i + 8, i + 6 + inner);
    return { version, flags, body };
  }
  throw new SubtextError("NO_PAYLOAD", "subtext: no valid payload found");
}

/**
 * Encode data into a cover text string with a hidden VS payload.
 *
 * @param data    - Uint8Array, string, or JSON-serializable value
 * @param cover   - visible text that carries the hidden payload
 * @param options - compression and/or encryption
 * @returns cover text with embedded VS payload
 */
export async function encode(
  data: Serializable,
  cover: string,
  options: EncodeOptions = {},
): Promise<string> {
  let body = serialize(data);
  let flags = 0x00;

  if (options.compress) {
    body = await compress(body);
    flags |= FLAG_COMPRESSED;
  }

  if (options.passphrase) {
    body = await encrypt(body, options.passphrase);
    flags |= FLAG_ENCRYPTED;
  }

  return embed(frame(flags, body), cover);
}

/**
 * Decode a VS payload from text, reversing the encode pipeline.
 *
 * @param text    - text containing an embedded VS payload
 * @param options - passphrase for decryption if needed
 * @returns original data (Uint8Array, string, or JSON value)
 * @throws if no payload found, wrong passphrase, or corrupt data
 */
export async function decode(
  text: string,
  options: DecodeOptions = {},
): Promise<Serializable> {
  const raw = extract(text);
  const { version, flags, body } = unframe(raw);

  if (version !== FORMAT_VERSION) {
    throw new SubtextError(
      "UNSUPPORTED_VERSION",
      `subtext: unsupported format version 0x${version
        .toString(16)
        .padStart(2, "0")}`,
    );
  }
  if (flags & ~KNOWN_FLAGS) {
    throw new SubtextError(
      "UNKNOWN_FLAGS",
      `subtext: unknown flag bits set (0x${flags.toString(16).padStart(2, "0")})`,
    );
  }

  let payload = body;

  if (flags & FLAG_ENCRYPTED) {
    if (!options.passphrase) {
      throw new SubtextError(
        "PASSPHRASE_REQUIRED",
        "subtext: passphrase required to decrypt",
      );
    }
    payload = await decrypt(payload, options.passphrase);
  }

  if (flags & FLAG_COMPRESSED) {
    payload = await decompress(payload);
  }

  return deserialize(payload);
}

// Re-export lower-level APIs for advanced use
export { encode as vsEncode, decode as vsDecode } from "./codec.js";
export { embed, extract } from "./steg.js";
export { serialize, deserialize } from "./serialize.js";
export { compress, decompress } from "./compress.js";
export { encrypt, decrypt } from "./crypto.js";
