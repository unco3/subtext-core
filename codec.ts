/**
 * VSCodec — byte ↔ Unicode Variation Selector
 *
 * Byte mapping:
 *   0x00–0x0F → U+FE00–U+FE0F   (Variation Selectors 1–16)
 *   0x10–0xFF → U+E0100–U+E01EF (Variation Selectors Supplement)
 *
 * `decode` returns ALL Variation Selector codepoints from the input, in order.
 * It is deterministic and does no heuristic run-detection: incidental VS
 * characters (e.g. emoji U+FE0F) are included verbatim in the output.
 *
 * Framing — distinguishing payload bytes from incidental VS — is the caller's
 * responsibility. subtext-core's top-level `encode`/`decode` handles this with
 * a magic+length header. If you call `vsDecode` directly, you must manage runs
 * or framing yourself.
 */

const VS1_BASE = 0xfe00; // bytes 0x00–0x0F
const VS2_BASE = 0xe0100; // bytes 0x10–0xFF

/** Encode a single byte to its Variation Selector string. */
export function byteToVS(byte: number): string {
  return String.fromCodePoint(
    byte < 0x10 ? VS1_BASE + byte : VS2_BASE + byte - 0x10,
  );
}

/** Encode a Uint8Array to a contiguous VS string. */
export function encode(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += byteToVS(b);
  return out;
}

/**
 * Decode all Variation Selector codepoints from text into bytes, in order.
 * Non-VS characters are skipped silently. Returns an empty array if none found.
 */
export function decode(text: string): Uint8Array {
  const out: number[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp >= VS1_BASE && cp <= VS1_BASE + 0x0f) {
      out.push(cp - VS1_BASE);
    } else if (cp >= VS2_BASE && cp <= VS2_BASE + 0xef) {
      out.push(cp - VS2_BASE + 0x10);
    }
  }
  return new Uint8Array(out);
}
