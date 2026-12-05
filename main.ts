// Entry program for the make.fun news-image-20261205 bounty.
//
// The repository holds one picture, entry.png: a one-page broadsheet
// summing up Saturday 5 December 2026 in 48 stories, each one sourced
// and given a certainty label (OFFICIAL / CONFIRMED / REPORTED / CLAIM).
// This is the early edition, drawn from the day's first editions at
// about 00:50 UTC. The grader runs this file with Node 22, no network,
// and grades whatever lands at /output/entry.png, so the program has
// one job: carry the picture there unchanged and prove the copy is
// whole. If the picture ever broke a contest limit, the program says
// so on stderr — a warning for a human, not a reason to change bytes.

import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BYTE_CAP = 1_048_576;
const EDGE_CAP = 1024;

function sha256Hex(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

// Width and height of a PNG (from its IHDR chunk) or a JPEG (from its
// first frame header), read from the first bytes. Returns null when the
// bytes are neither format.
function pictureDimensions(head: Buffer): { width: number; height: number } | null {
  const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (head.length >= 24 && pngMagic.every((byte, i) => head[i] === byte)) {
    return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
  }
  if (head.length < 3 || head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) {
    return null;
  }
  let cursor = 2;
  while (cursor + 9 <= head.length && head[cursor] === 0xff) {
    const marker = head[cursor + 1];
    if (marker === 0xff) {
      cursor += 1;
    } else if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      cursor += 2;
    } else if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { width: head.readUInt16BE(cursor + 7), height: head.readUInt16BE(cursor + 5) };
    } else if (marker === 0xd9 || marker === 0xda) {
      return null;
    } else {
      cursor += 2 + head.readUInt16BE(cursor + 2);
    }
  }
  return null;
}

function limitComplaints(bytes: Buffer): string[] {
  const complaints: string[] = [];
  if (bytes.length > BYTE_CAP) {
    complaints.push(`entry.png is ${bytes.length} bytes (cap ${BYTE_CAP})`);
  }
  const size = pictureDimensions(bytes.subarray(0, Math.min(bytes.length, 4 * 1024 * 1024)));
  if (size === null) {
    complaints.push("entry.png is neither a PNG nor a JPEG whose size can be read");
  } else if (size.width > EDGE_CAP || size.height > EDGE_CAP) {
    complaints.push(`entry.png is ${size.width}x${size.height} pixels (cap ${EDGE_CAP}x${EDGE_CAP})`);
  }
  return complaints;
}

const here = dirname(fileURLToPath(import.meta.url));
const picturePath = join(here, "entry.png");
if (!existsSync(picturePath)) {
  console.error(`no picture beside this program: ${picturePath}`);
  process.exit(1);
}

const picture = readFileSync(picturePath);
const outDir = process.env["MAKEFUN_OUTPUT_DIR"] ?? "/output";
const outPath = join(outDir, "entry.png");
mkdirSync(outDir, { recursive: true });
copyFileSync(picturePath, outPath);

// The copy must be the picture, byte for byte: hash the file that was
// written and compare it with the picture, so a short write on a full
// disk cannot pass silently. The size is checked first because it is
// the cheapest sign that the write was cut short.
const written = readFileSync(outPath);
if (written.length !== picture.length) {
  console.error(`copy is not whole: wrote ${written.length} of ${picture.length} bytes`);
  process.exit(1);
}
if (sha256Hex(written) !== sha256Hex(picture)) {
  console.error("copy is not whole: the written bytes hash differently from the picture");
  process.exit(1);
}

for (const complaint of limitComplaints(picture)) {
  console.error(`entry.png warning: ${complaint}`);
}
console.log(
  `wrote ${outPath} (${statSync(outPath).size} bytes, sha256 ${sha256Hex(written).slice(0, 16)}…)`,
);
