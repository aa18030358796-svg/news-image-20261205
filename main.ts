// News-image entry (Node 22, standard library only): the image is the
// entry.png beside this file, and this program copies it to
// /output/entry.png. Before copying it checks the file really is a PNG
// (its 8 magic bytes) and afterwards reports the copied file's size and
// destination. The judge sees exactly the bytes copied.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, closeSync, fstatSync, openSync, readSync, statSync } from 'node:fs';
import { join } from 'node:path';

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const picture = new URL('./entry.png', import.meta.url);

// Verify entry.png really is a PNG (its 8 magic bytes) before copying it:
// a file renamed to .png that is not one must never reach the gate.
const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const magicFd = openSync(picture, 'r');
try {
  const magic = Buffer.alloc(8);
  if (
    readSync(magicFd, magic, 0, 8, 0) !== 8 ||
    pngMagic.some((v, i) => magic[i] !== v)
  ) {
    console.error(
      'main.ts: entry.png is not a PNG (its first 8 bytes are not the PNG magic); refusing to copy it',
    );
    process.exit(1);
  }
} finally {
  closeSync(magicFd);
}

const dest = join(outDir, 'entry.png');
copyFileSync(picture, dest);
console.log(
  `main.ts: copied entry.png (${statSync(dest).size.toLocaleString('en-US')} bytes) to ${dest}`,
);

// The gate's limits: a whole PNG or JPEG of at most 1 MiB and 1024 by 1024
// pixels. The gate refuses a picture past them, not this program, which
// copies it either way; the check below names each limit entry.png is past,
// so a local run shows it before you submit. The picture this entry ships
// is 1024 by 1024 and well under 1 MiB, so the check stays silent.
for (const line of gateComplaints(picture, 1048576, 1024, 1024)) {
  console.error(line);
}

/**
 * Each gate limit the picture at `file` is past, one line each, under a line
 * naming it: its bytes, its pixel size from the PNG's IHDR or the JPEG's
 * frame header, or no PNG or JPEG at all; none when it is within them.
 * Reads at most the file's first 4 MiB.
 */
function gateComplaints(
  file: URL,
  maxBytes: number,
  maxWidth: number,
  maxHeight: number,
): string[] {
  const fd = openSync(file, 'r');
  let bytes: number;
  let head: Buffer;
  try {
    bytes = fstatSync(fd).size;
    head = Buffer.alloc(Math.min(bytes, 4 * 1024 * 1024));
    head = head.subarray(0, readSync(fd, head, 0, head.length, 0));
  } finally {
    closeSync(fd);
  }
  const name = file.pathname.slice(file.pathname.lastIndexOf('/') + 1);
  const size = readPictureSize(head);
  const found: string[] = [];
  if (bytes > maxBytes) {
    found.push(
      `picture cap: ${name} is ${bytes.toLocaleString('en-US')} bytes (max ${maxBytes.toLocaleString('en-US')})`,
    );
  }
  if (size === null) {
    found.push(
      `picture: ${name} is neither a PNG nor a JPEG whose size can be read (by its first bytes, whatever its name says)`,
    );
  } else if (size.width > maxWidth || size.height > maxHeight) {
    found.push(
      `picture cap: ${name} is ${size.width}x${size.height} pixels (max ${maxWidth}x${maxHeight})`,
    );
  } else if (size.width < 1 || size.height < 1) {
    found.push(`picture cap: ${name} is ${size.width}x${size.height} pixels (min 1x1)`);
  }
  if (found.length === 0) return [];
  const facts =
    size === null
      ? `${bytes.toLocaleString('en-US')} bytes`
      : `${bytes.toLocaleString('en-US')} bytes, ${size.width}x${size.height} pixels`;
  return [
    `main.ts: copied ${name} (${facts}), but the gate refuses it (${found.length} reason${found.length === 1 ? '' : 's'}):`,
    ...found.map((line) => `  ${line}`),
  ];
}

/** A PNG's or a JPEG's width and height in pixels from its first bytes. */
function readPictureSize(b: Uint8Array): { width: number; height: number } | null {
  const u16 = (at: number): number => (b[at]! << 8) | b[at + 1]!;
  const u32 = (at: number): number =>
    ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
  const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (
    b.length >= 24 &&
    pngMagic.every((v, i) => b[i] === v) &&
    String.fromCharCode(...b.subarray(12, 16)) === 'IHDR'
  ) {
    return { width: u32(16), height: u32(20) };
  }
  if (b.length < 3 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  // A JPEG: walk its segments to the first frame header (SOF0-SOF15,
  // skipping DHT, JPG and DAC).
  let at = 2;
  while (at + 9 <= b.length && b[at] === 0xff) {
    const m = b[at + 1]!;
    if (m === 0xff) at += 1;
    else if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) at += 2;
    else if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
      return { width: u16(at + 7), height: u16(at + 5) };
    else if (m === 0xd9 || m === 0xda) return null;
    else at += 2 + u16(at + 2);
  }
  return null;
}
