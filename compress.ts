/**
 * Thin wrapper around the native CompressionStream / DecompressionStream API.
 *
 * Supported environments:
 *   Chrome 80+, Safari 16.4+, Firefox 113+, Node.js 18+
 *
 * Uses 'deflate-raw' (RFC 1951) — no zlib/gzip header overhead,
 * which matters when the output is VS-encoded (3–4 bytes per byte).
 */

async function collectStream(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  const reader = stream.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export async function compress(data: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream("deflate-raw");
  const writer = cs.writable.getWriter();
  await writer.write(data as BufferSource);
  await writer.close();
  return collectStream(cs.readable);
}

export async function decompress(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  await writer.write(data as BufferSource);
  await writer.close();
  return collectStream(ds.readable);
}
