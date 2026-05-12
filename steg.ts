/**
 * Steganography layer — embed VS payload into cover text.
 *
 * Embedding strategy:
 *   cover[0 grapheme] + <VS payload> + cover[rest]
 *
 * The VS run is sandwiched between visible characters, invisible in rendered
 * output, and survives copy-paste through most communication channels
 * (Slack, email, Notes, etc.).
 *
 * The split point uses Intl.Segmenter to respect grapheme clusters, so ZWJ
 * sequences (👨‍👩‍👧‍👦), regional indicator pairs (🇯🇵), and combining
 * marks (é as e + U+0301) are not torn apart.
 *
 * `extract` returns *all* VS bytes in the text, including any incidental VS
 * (e.g. emoji U+FE0F). The top-level decode handles framing; if you use
 * `extract` directly, you must locate your payload yourself.
 */

import { encode, decode } from "./codec.js";
import { SubtextError } from "./error.js";

const segmenter = new Intl.Segmenter();

/**
 * Embed a VS-encoded payload after the first grapheme cluster of the cover.
 * @param payload - raw bytes to hide
 * @param cover   - visible text (must be at least 1 character)
 */
export function embed(payload: Uint8Array, cover: string): string {
  if (cover.length === 0) throw new SubtextError("EMPTY_COVER", "subtext: cover text must not be empty");
  const head = segmenter.segment(cover).containing(0)!.segment;
  return head + encode(payload) + cover.slice(head.length);
}

/**
 * Extract all VS bytes from text in order. Non-VS characters are skipped.
 * Returns an empty Uint8Array if no VS characters are found.
 */
export function extract(text: string): Uint8Array {
  return decode(text);
}
