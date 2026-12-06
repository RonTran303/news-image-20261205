// main.ts — entry program for the make.fun news-image-20261205 bounty.
//
// The finished work in this repo is a single picture, entry.png: one
// broadsheet page that sums up Saturday 5 December 2026 in 48 stories.
// This is the final, full-day edition — the early edition's "due" items
// are now real results (Chelsea 3–0 Liverpool, Doha Forum day one, the
// Nepal monarchist rally, the fifth day of strikes on Kyiv, Bitcoin's
// 5 December close). Every story on the page names its outlet and carries
// a certainty tag: OFFICIAL, CONFIRMED, REPORTED or CLAIM.
//
// What this program does, and nothing else: it takes entry.png from
// beside this file, checks it against the contest limits, and writes an
// identical copy to /output/entry.png. The copy is verified afterwards by
// comparing hashes, so a truncated or altered write cannot slip through
// silently. It runs under Node 22 with only the standard library, needs
// no network, and produces the same bytes on every run.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 1_048_576; // 1 MiB, the contest's file-size ceiling
const MAX_EDGE = 1024; // neither side of the picture may exceed this

const here = dirname(fileURLToPath(import.meta.url));
const sourcePath = join(here, "entry.png");
const targetDir = "/output";
const targetPath = join(targetDir, "entry.png");

function digestHex(data: Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

// The PNG signature is eight fixed bytes; the IHDR chunk that follows
// holds the width at byte offset 16 and the height at offset 20, both
// big-endian. Anything else is not a PNG this program will accept.
function pngSize(data: Buffer): { width: number; height: number } {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const matches = signature.every((b, i) => data[i] === b);
  if (data.length < 24 || !matches) {
    throw new Error("entry.png is not a PNG file (bad signature)");
  }
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

if (!existsSync(sourcePath)) {
  console.error(`missing input: ${sourcePath}`);
  process.exit(1);
}

const picture = readFileSync(sourcePath);
const { width, height } = pngSize(picture);

if (picture.length > MAX_BYTES) {
  console.error(
    `entry.png is ${picture.length} bytes, over the ${MAX_BYTES}-byte limit`,
  );
  process.exit(1);
}
if (width > MAX_EDGE || height > MAX_EDGE) {
  console.error(`entry.png is ${width}x${height}, over the ${MAX_EDGE}px edge limit`);
  process.exit(1);
}

const before = digestHex(picture);
mkdirSync(targetDir, { recursive: true });
writeFileSync(targetPath, picture);

// Read the copy back and hash it: the entry only counts if the bytes
// that land in /output are exactly the bytes that were checked above.
// Size is compared too, so a short write fails even if the hash code
// were ever skipped over by mistake.
const written = readFileSync(targetPath);
const after = digestHex(written);
if (written.length !== picture.length) {
  console.error(
    `copy size mismatch: wrote ${written.length} bytes, expected ${picture.length}`,
  );
  process.exit(1);
}
if (after !== before) {
  console.error(`copy mismatch: wrote ${after}, expected ${before}`);
  process.exit(1);
}

console.log(
  `wrote ${targetPath}: ${width}x${height}, ${picture.length} bytes, sha256 ${before}`,
);
