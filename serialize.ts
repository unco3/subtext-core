/**
 * Type-tagged serialization for subtext-core payloads.
 *
 * Wire format: [1-byte type tag][payload bytes]
 *
 * Type tags:
 *   0x00 = Uint8Array  (raw bytes, passed through as-is)
 *   0x01 = UTF-8 string
 *   0x02 = JSON        (stringified, UTF-8 encoded; covers arrays, numbers,
 *                       booleans, null, objects)
 *
 * The discriminator lives as the first byte of every serialized payload,
 * before any compression or encryption. This ensures format identity
 * survives the full encode→decode round trip regardless of other options.
 */

import { SubtextError } from "./error.js";

export const TYPE_BYTES = 0x00;
export const TYPE_STRING = 0x01;
export const TYPE_JSON = 0x02;

/** Any value representable as JSON. */
export type JSONValue =
  | string
  | number
  | boolean
  | null
  | JSONValue[]
  | { [key: string]: JSONValue };

/** Anything subtext-core can serialize. */
export type Serializable = Uint8Array | JSONValue;

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true });

function concat(tag: number, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(1 + payload.length);
  out[0] = tag;
  out.set(payload, 1);
  return out;
}

export function serialize(data: Serializable): Uint8Array {
  if (data instanceof Uint8Array) {
    return concat(TYPE_BYTES, data);
  }
  if (typeof data === "string") {
    return concat(TYPE_STRING, enc.encode(data));
  }
  // numbers, booleans, null, arrays, objects → JSON
  return concat(TYPE_JSON, enc.encode(JSON.stringify(data)));
}

export function deserialize(bytes: Uint8Array): Serializable {
  if (bytes.length === 0) throw new SubtextError("EMPTY_PAYLOAD", "subtext: empty payload");

  const tag = bytes[0]!;
  const payload = bytes.subarray(1);

  switch (tag) {
    case TYPE_BYTES:
      return payload;
    case TYPE_STRING:
      return dec.decode(payload);
    case TYPE_JSON:
      return JSON.parse(dec.decode(payload)) as JSONValue;
    default:
      throw new SubtextError(
        "INVALID_TYPE_TAG",
        `subtext: unknown type tag 0x${tag.toString(16).padStart(2, "0")}`,
      );
  }
}
