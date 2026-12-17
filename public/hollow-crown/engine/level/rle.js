// Run-length layers as text. Bytes: for each run, its length as an unsigned LEB128 varint, then the
// value byte. The bytes are base64 (standard alphabet, with padding). Level files prefix 'rle:'.

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const DEC = new Int16Array(128).fill(-1);
for (let i = 0; i < 64; i++) DEC[B64.charCodeAt(i)] = i;

export function rle(data) {
  const bytes = [];
  for (let i = 0; i < data.length;) {
    const v = data[i];
    let j = i + 1;
    while (j < data.length && data[j] === v) j++;
    let n = j - i;
    while (n >= 0x80) { bytes.push((n & 0x7f) | 0x80); n = Math.floor(n / 128); }
    bytes.push(n, v);
    i = j;
  }
  return toBase64(bytes);
}

export function unrle(str, n) {
  const bytes = fromBase64(str);
  const out = new Uint8Array(n);
  let o = 0;
  for (let i = 0; i < bytes.length;) {
    let len = 0, mul = 1, b;
    do {
      if (i >= bytes.length) throw new Error('rle: cut off run length');
      b = bytes[i++]; len += (b & 0x7f) * mul; mul *= 128;
    } while (b & 0x80);
    if (i >= bytes.length) throw new Error('rle: run without a value');
    if (o + len > n) throw new Error(`rle: data longer than length ${n}`);
    out.fill(bytes[i++], o, o + len);
    o += len;
  }
  if (o !== n) throw new Error(`rle: data length ${o} is not the asked length ${n}`);
  return out;
}

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    const t = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    s += B64[(t >> 18) & 63] + B64[(t >> 12) & 63] + (b === undefined ? '=' : B64[(t >> 6) & 63]) + (c === undefined ? '=' : B64[t & 63]);
  }
  return s;
}

function fromBase64(s) {
  const clean = s.replace(/=+$/, '');
  const out = new Uint8Array(Math.floor(clean.length * 3 / 4));
  let o = 0, acc = 0, bits = 0;
  for (let i = 0; i < clean.length; i++) {
    const c = clean.charCodeAt(i), v = c < 128 ? DEC[c] : -1;
    if (v < 0) throw new Error('rle: not base64');
    acc = ((acc << 6) | v) & 0xffffff; bits += 6;
    if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; }
  }
  return out;
}
