// The entry for news-image-20261205, written for Node 22 with only the
// standard library. It takes the picture this repository holds,
// entry.png, and places one copy of it at /output/entry.png.
//
// The picture is read into memory once. Before anything is written, the
// first bytes are checked against the PNG signature, and the width and
// height are read out of the IHDR chunk, so a file that is not really a
// PNG can never be passed off as one. The copy is byte for byte the same
// file, and the run prints how many bytes it wrote and where.
//
// Run it outside the grader like this:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import fs from 'node:fs';
import path from 'node:path';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_BYTES = 1024 * 1024;
const MAX_SIDE = 1024;

const here = new URL('./entry.png', import.meta.url);
const targetDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const target = path.join(targetDir, 'entry.png');

const picture = fs.readFileSync(here);

// The file must open with the PNG signature; anything else is refused
// before a single byte is written.
if (picture.length < PNG_SIGNATURE.length || !picture.subarray(0, 8).equals(PNG_SIGNATURE)) {
  console.error('entry.png does not start with the PNG signature; refusing to write it out');
  process.exit(1);
}

const size = pngDimensions(picture);
if (size === null) {
  console.error('entry.png has a PNG signature but no readable IHDR chunk; refusing to write it out');
  process.exit(1);
}

// A whole PNG ends with its IEND chunk; a file cut short is refused too.
if (!endsWithIend(picture)) {
  console.error('entry.png has no IEND chunk at its end; refusing to write it out');
  process.exit(1);
}

fs.mkdirSync(targetDir, { recursive: true });
fs.writeFileSync(target, picture);
console.log(`wrote ${picture.length.toLocaleString('en-US')} bytes (${size.width}x${size.height}) to ${target}`);

// The gate only accepts a whole picture of at most 1 MiB and 1024 by 1024
// pixels. This program writes the picture whatever its size, and says here
// which limit it is over, so a local run shows the problem before submit.
for (const problem of gateProblems(picture.length, size)) {
  console.error(`gate: ${problem}`);
}

/** Width and height from a PNG's IHDR chunk, or null when it has none. */
function pngDimensions(buf) {
  // A PNG starts with its 8-byte signature, then a 4-byte length, the
  // four letters IHDR, and the width and height as 4-byte big-endian ints.
  if (buf.length < 24) return null;
  if (buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/** True when the buffer ends with a PNG IEND chunk (length 0, "IEND", CRC). */
function endsWithIend(buf) {
  if (buf.length < 12) return false;
  const tail = buf.subarray(buf.length - 12);
  return tail.readUInt32BE(0) === 0 && tail.toString('ascii', 4, 8) === 'IEND';
}

/** Every gate limit a picture of this size is over, in plain words. */
function gateProblems(bytes, size) {
  const problems = [];
  if (bytes > MAX_BYTES) {
    problems.push(`entry.png is ${bytes.toLocaleString('en-US')} bytes, over the 1 MiB cap`);
  }
  if (size.width > MAX_SIDE || size.height > MAX_SIDE) {
    problems.push(`entry.png is ${size.width}x${size.height} pixels, over the 1024 by 1024 cap`);
  }
  if (size.width < 1 || size.height < 1) {
    problems.push(`entry.png is ${size.width}x${size.height} pixels, below the 1 by 1 minimum`);
  }
  return problems;
}
