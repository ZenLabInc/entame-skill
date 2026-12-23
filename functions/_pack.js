// スキルのフォルダを 1 つの .tar.gz にする(1 コマンドで入る・npx skills add で入る)。
// 中身が同じなら必ず同じバイト列になる(sha256 を索引に載せるため)。圧縮はしない(gzip の「そのまま」の塊)。
import { sha256hex, withSource } from './_lib.js';

const enc = new TextEncoder();
const FORMAT = 'v1';   // 作り方を変えたら上げる(覚えてある sha256 を作り直すため)

export function licenseText(s) {
  const y = new Date(Number(s.created_at) + 9 * 3600 * 1000).getUTCFullYear();
  return `MIT License

Copyright (c) ${y} ${s.creator_name}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;
}

// 配るファイルの一覧(SKILL.md に元の URL を入れ、LICENSE が無ければ足す)
export function distFiles(s) {
  const out = s.files.map((f) => ({ path: f.path, content: withSource(s.id, f.path, f.content) }));
  if (!out.some((f) => /^licen[sc]e(\.|$)/i.test(f.path))) out.push({ path: 'LICENSE', content: licenseText(s) });
  return out;
}

function header(path, size, mtime) {
  const h = new Uint8Array(512);
  const put = (off, len, str) => h.set(enc.encode(str).subarray(0, len), off);
  let name = path, prefix = '';
  if (name.length > 100) {   // 場所は英数字だけなので、文字数 = バイト数
    const i = name.lastIndexOf('/', 155);
    prefix = name.slice(0, i); name = name.slice(i + 1);
    if (i < 1 || name.length > 100) throw new Error('path too long: ' + path);
  }
  const oct = (n, len) => n.toString(8).padStart(len - 1, '0') + '\0';
  put(0, 100, name); put(100, 8, oct(0o644, 8)); put(108, 8, oct(0, 8)); put(116, 8, oct(0, 8));
  put(124, 12, oct(size, 12)); put(136, 12, oct(mtime, 12)); put(148, 8, '        '); put(156, 1, '0');
  put(257, 6, 'ustar\0'); put(263, 2, '00'); put(345, 155, prefix);
  put(148, 8, h.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0') + '\0 ');
  return h;
}

let CRC;
function crc32(b) {
  if (!CRC) { CRC = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[i] = c >>> 0; } }
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

export function tarGz(files, mtimeMs) {
  const parts = [], mt = Math.floor(Number(mtimeMs) / 1000);
  for (const f of files) {
    const b = enc.encode(f.content);
    parts.push(header(f.path, b.length, mt), b, new Uint8Array((512 - (b.length % 512)) % 512));
  }
  parts.push(new Uint8Array(1024));
  const tar = concat(parts);
  const gz = [new Uint8Array([31, 139, 8, 0, 0, 0, 0, 0, 0, 255])];
  for (let i = 0; i < tar.length; i += 65535) {
    const n = Math.min(65535, tar.length - i);
    gz.push(new Uint8Array([i + n >= tar.length ? 1 : 0, n & 255, n >> 8, ~n & 255, (~n >> 8) & 255]), tar.subarray(i, i + n));
  }
  const tail = new Uint8Array(8), dv = new DataView(tail.buffer);
  dv.setUint32(0, crc32(tar), true); dv.setUint32(4, tar.length, true);
  gz.push(tail);
  return concat(gz);
}

export function pack(s) { return tarGz(distFiles(s), s.updated_at); }

// 索引に載せる sha256。計算は重いので、スキルの表に「作り方:更新した時刻:sha256」で覚えておく
export async function digestOf(env, s, getFull) {
  const key = `${FORMAT}:${s.updated_at}:`;
  if (String(s.digest || '').startsWith(key)) return s.digest.slice(key.length);
  const full = s.files ? s : await getFull(s.id);
  const h = await sha256hex(pack(full));
  await env.DB.prepare('UPDATE skills SET digest = ? WHERE id = ?').bind(key + h, s.id).run();
  return h;
}
