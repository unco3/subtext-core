# subtext-core

[日本語版](./README-ja.md)

Embed arbitrary data in Unicode Variation Selectors — invisible to the eye, survives copy-paste through Slack, email, Notes, and most communication channels.

```ts
import { encode, decode } from "subtext-core";

const text = await encode({ name: "田中花子", score: 42 }, "(=･ω･=)");
// → "(=･ω･=)"  ← looks like just a cat face

const data = await decode(text);
// → { name: "田中花子", score: 42 }
```

## How it works

Unicode defines 256 Variation Selector codepoints (U+FE00–U+FE0F and U+E0100–U+E01EF). These are invisible formatting characters designed to select glyph variants. Their count matches the byte range 0x00–0xFF exactly — which means any byte sequence can be encoded as a string of invisible characters appended to ordinary text.

The encoded text looks and copies like normal text. `view-source`, `od -c`, vim — none reveal the payload without knowing to look for VS characters.

## Install

```bash
npm install subtext-core
```

## API

### `encode(data, cover, options?)`

```ts
encode(
  data: Uint8Array | string | JSONValue,
  cover: string,
  options?: {
    compress?: boolean;   // deflate-raw via CompressionStream. Default: false
    passphrase?: string;  // AES-256-GCM + PBKDF2(600k). Default: none
  }
): Promise<string>
```

### `decode(text, options?)`

```ts
decode(
  text: string,
  options?: {
    passphrase?: string;  // required if payload was encrypted
  }
): Promise<Uint8Array | string | JSONValue>
```

## Wire format

Encoded payload (before VS encoding):

```
[magic 2B = 0xAB 0xCD][length 4B BE][version 1B][flags 1B][body]

length = byte count of (version + flags + body)
version = 0x01

flags:
  bit 0 (0x01): body is compressed (deflate-raw)
  bit 1 (0x02): body is encrypted  (AES-256-GCM)

body (before any compression/encryption) = [1-byte type tag][bytes]

type tags:
  0x00 = Uint8Array
  0x01 = UTF-8 string
  0x02 = JSON
```

Encrypted blob (when bit 1 is set):

```
[crypto version 1B = 0x01][salt 16B][IV 12B][ciphertext + 16B GCM tag]
KDF: PBKDF2-HMAC-SHA256, 600,000 iterations
```

The magic marker lets the decoder locate the payload even when the cover text contributes incidental Variation Selectors (e.g. emoji U+FE0F).

## Overhead

Each VS character occupies 3 or 4 UTF-8 bytes (3 for U+FE00–U+FE0F, 4 for the supplement). So a 100-byte payload becomes ~350 invisible bytes. Use `compress: true` for highly compressible inputs to offset this.

The frame itself adds 8 bytes (magic + length + version + flags). Encryption adds 45 bytes (version + salt + IV + GCM tag).

**Recommended payload size: up to a few hundred KB.** subtext-core buffers the entire payload in memory through every stage (serialize → compress → encrypt → VS encode), and the 3–4× VS expansion plus PBKDF2 cost mean MB-scale payloads will be slow and memory-hungry without being practical to carry over chat channels anyway.

## Limitations

- **Channels that normalize text may strip VS characters.** Twitter's input normalization, some Markdown renderers, and code-block formatters in certain chat platforms are known to drop them. Test against your target channel before relying on it.
- **Copy-paste fidelity varies.** Slack, Discord (plain text), Gmail, Apple Mail, Notes, and most rich-text editors preserve VS characters. Terminals usually preserve them too, but `tr`/`sed` pipelines may not.
- **Not security-grade steganography.** Anyone who knows to look for Variation Selectors will find the payload trivially. Use the encryption option if confidentiality matters.
- **JSON schema validation is the caller's responsibility.** When the decoded payload is JSON, subtext-core returns the result of `JSON.parse` as-is — it does not verify the shape. If you need runtime type safety, use a schema library (Zod, Valibot, TypeBox) on the returned value.

## Errors

All errors thrown by the library are instances of `SubtextError` with a discriminating `code`:

```ts
import { decode, SubtextError } from "subtext-core";

try {
  const data = await decode(text, { passphrase });
} catch (e) {
  if (e instanceof SubtextError) {
    switch (e.code) {
      case "NO_PAYLOAD":          /* no subtext in this text */          break;
      case "PASSPHRASE_REQUIRED": /* encrypted; ask for passphrase */    break;
      case "DECRYPT_FAILED":      /* wrong passphrase or tampered */     break;
      case "UNSUPPORTED_VERSION": /* upgrade subtext-core */             break;
    }
  }
}
```

Full code list: `NO_PAYLOAD`, `UNSUPPORTED_VERSION`, `UNKNOWN_FLAGS`, `DECRYPT_FAILED`, `PASSPHRASE_REQUIRED`, `INVALID_TYPE_TAG`, `EMPTY_COVER`, `EMPTY_PAYLOAD`, `CORRUPT_PAYLOAD`.

## Low-level API

```ts
import { vsEncode, vsDecode }       from "subtext-core"; // byte ↔ VS
import { embed, extract }           from "subtext-core"; // steg layer
import { serialize, deserialize }   from "subtext-core"; // type-tagged bytes
import { compress, decompress }     from "subtext-core"; // deflate-raw
import { encrypt, decrypt }         from "subtext-core"; // AES-GCM
```

`vsDecode` returns *all* VS bytes in input order (no run heuristic). If you call it directly without the top-level framing, you must manage payload boundaries yourself.

## Requirements

- Browser: Chrome 87+, Safari 16.4+, Firefox 125+
- Node.js: 18+
- Zero runtime dependencies

(Firefox 125+ is required for `Intl.Segmenter`, used to keep grapheme clusters intact in cover text.)

## License

MIT
