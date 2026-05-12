/**
 * subtext-core error type.
 *
 * All errors thrown by the library are instances of `SubtextError` and carry
 * a discriminating `code`, so callers can branch programmatically without
 * matching on `.message` strings.
 *
 * Example:
 *   try {
 *     await decode(text, { passphrase });
 *   } catch (e) {
 *     if (e instanceof SubtextError && e.code === "DECRYPT_FAILED") {
 *       promptForPassphraseAgain();
 *     } else {
 *       throw e;
 *     }
 *   }
 */

export type SubtextErrorCode =
  | "NO_PAYLOAD"            // magic marker not found in input
  | "UNSUPPORTED_VERSION"   // outer format or crypto version not recognized
  | "UNKNOWN_FLAGS"         // flags byte has bits set we don't understand
  | "DECRYPT_FAILED"        // wrong passphrase or tampered ciphertext
  | "PASSPHRASE_REQUIRED"   // payload is encrypted but no passphrase provided
  | "INVALID_TYPE_TAG"      // serialized data has an unknown type tag
  | "EMPTY_COVER"           // cover text was empty
  | "EMPTY_PAYLOAD"         // serialized payload was empty
  | "CORRUPT_PAYLOAD";      // payload structure is malformed (e.g. truncated)

export class SubtextError extends Error {
  constructor(
    public readonly code: SubtextErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "SubtextError";
  }
}
