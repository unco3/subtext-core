# subtext-core

[English](./README.md)

任意のデータを Unicode の Variation Selector に埋め込むライブラリ。目には見えず、Slack・メール・Notes など大半の通信チャネルのコピペを通過します。

```ts
import { encode, decode } from "subtext-core";

const text = await encode({ name: "田中花子", score: 42 }, "(=･ω･=)");
// → "(=･ω･=)"  ← 見た目はただの猫の顔

const data = await decode(text);
// → { name: "田中花子", score: 42 }
```

## 仕組み

Unicode には 256 個の Variation Selector コードポイント（U+FE00–U+FE0F と U+E0100–U+E01EF）が定義されています。これらは異体字選択用の不可視書式制御文字で、その個数がちょうどバイト範囲 0x00–0xFF と一致します。任意のバイト列を、通常のテキストに付加した不可視文字列として符号化できます。

エンコード後のテキストは見た目・コピー挙動ともに通常のテキストと変わりません。`view-source`・`od -c`・vim — いずれも VS 文字を探す目で見ない限り payload を露呈しません。

## インストール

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
    compress?: boolean;   // CompressionStream による deflate-raw。デフォルト: false
    passphrase?: string;  // AES-256-GCM + PBKDF2(600k)。デフォルト: なし
  }
): Promise<string>
```

### `decode(text, options?)`

```ts
decode(
  text: string,
  options?: {
    passphrase?: string;  // payload が暗号化されている場合は必須
  }
): Promise<Uint8Array | string | JSONValue>
```

## ワイヤフォーマット

エンコード後の payload（VS 符号化前）:

```
[magic 2B = 0xAB 0xCD][length 4B BE][version 1B][flags 1B][body]

length  = (version + flags + body) のバイト数
version = 0x01

flags:
  bit 0 (0x01): body が圧縮されている (deflate-raw)
  bit 1 (0x02): body が暗号化されている (AES-256-GCM)

body（圧縮・暗号化前） = [1 バイトの型タグ][バイト列]

型タグ:
  0x00 = Uint8Array
  0x01 = UTF-8 文字列
  0x02 = JSON
```

暗号化 blob（bit 1 がセットされている場合）:

```
[crypto version 1B = 0x01][salt 16B][IV 12B][ciphertext + 16B GCM tag]
KDF: PBKDF2-HMAC-SHA256, 600,000 iterations
```

magic マーカーがあるため、カバーテキストに偶発的な Variation Selector（絵文字の U+FE0F など）が含まれていてもデコーダは payload を正しく位置特定できます。

## オーバーヘッド

VS 文字 1 つあたり UTF-8 で 3 または 4 バイトを占有します（U+FE00–U+FE0F が 3 バイト、Supplement が 4 バイト）。100 バイトの payload はおよそ 350 バイトの不可視データになります。圧縮効率の良い入力にはオフセットとして `compress: true` を利用してください。

フレーム自体は 8 バイト（magic + length + version + flags）、暗号化はさらに 45 バイト（version + salt + IV + GCM tag）を加算します。

**推奨ペイロードサイズの目安: 数百 KB まで。** subtext-core は各段階（serialize → compress → encrypt → VS encode）でペイロード全体をメモリ上にバッファします。VS による 3〜4 倍の膨張と PBKDF2 のコストを考えると、MB 級のペイロードは速度・メモリの両面で重く、そもそもチャットチャネルに載せるのが現実的ではありません。

## 制限事項

- **テキスト正規化を行うチャネルは VS 文字を剥がす可能性があります。** Twitter の入力正規化、一部の Markdown レンダラ、特定チャットプラットフォームのコードブロック整形などで脱落することが確認されています。本番チャネルでは事前にテストしてください。
- **コピペの忠実度はチャネル依存です。** Slack、Discord（プレーンテキスト）、Gmail、Apple Mail、Notes、大半のリッチテキストエディタは VS 文字を保持します。ターミナルも通常は保持しますが、`tr` や `sed` を介すと落ちる場合があります。
- **セキュリティ用途のステガノグラフィではありません。** Variation Selector の存在を知っている人にとっては payload の存在は自明です。機密性が必要な場合は暗号化オプションを使用してください。
- **JSON の構造検証は呼び出し側の責任です。** デコードされた payload が JSON の場合、subtext-core は `JSON.parse` の結果をそのまま返します — 構造の検証は行いません。実行時の型安全性が必要な場合は Zod・Valibot・TypeBox などのスキーマライブラリを返却値に対して使用してください。

## エラー

ライブラリが投げるエラーはすべて `SubtextError` インスタンスで、`code` プロパティで判別できます:

```ts
import { decode, SubtextError } from "subtext-core";

try {
  const data = await decode(text, { passphrase });
} catch (e) {
  if (e instanceof SubtextError) {
    switch (e.code) {
      case "NO_PAYLOAD":          /* テキストに subtext が無い */         break;
      case "PASSPHRASE_REQUIRED": /* 暗号化されている。passphrase 要求 */  break;
      case "DECRYPT_FAILED":      /* パスフレーズ違いか改竄 */            break;
      case "UNSUPPORTED_VERSION": /* subtext-core をアップグレード */     break;
    }
  }
}
```

全コード一覧: `NO_PAYLOAD`, `UNSUPPORTED_VERSION`, `UNKNOWN_FLAGS`, `DECRYPT_FAILED`, `PASSPHRASE_REQUIRED`, `INVALID_TYPE_TAG`, `EMPTY_COVER`, `EMPTY_PAYLOAD`, `CORRUPT_PAYLOAD`。

## 低レベル API

```ts
import { vsEncode, vsDecode }       from "subtext-core"; // バイト ↔ VS
import { embed, extract }           from "subtext-core"; // ステガノグラフィ層
import { serialize, deserialize }   from "subtext-core"; // 型タグ付きバイト列
import { compress, decompress }     from "subtext-core"; // deflate-raw
import { encrypt, decrypt }         from "subtext-core"; // AES-GCM
```

`vsDecode` は入力中の全 VS 文字をその順序のまま返します（run ヒューリスティクスは行いません）。上位層の framing を介さず直接呼び出す場合は、自分で payload 境界を管理する必要があります。

## 動作要件

- ブラウザ: Chrome 87+、Safari 16.4+、Firefox 125+
- Node.js: 18+
- ランタイム依存ゼロ

（Firefox 125+ はカバーテキストの grapheme cluster を保つために使用する `Intl.Segmenter` のための要件です。）

## ライセンス

MIT
