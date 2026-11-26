// main.ts — news-image-20261125 v3 entry runner (Node 22, stdlib only).
// Reads entry.jpg from the repo root, verifies it against the pinned
// sha256 + byte length, writes it to MAKEFUN_OUTPUT_DIR, and writes
// dossier.json pinning the same hash + length. Throws if
// MAKEFUN_OUTPUT_DIR is unset (no ./output fallback) or if the
// entry image does not match the pinned values.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ENTRY_NAME = "entry.jpg";
const EXPECTED_SHA256 =
  "20e2012eb25d196a1cfb14d840ec2b88031a41deacfdf5bf48007f7ba0bc9101";
const EXPECTED_LENGTH = 423426;

const outDir = process.env.MAKEFUN_OUTPUT_DIR;
if (!outDir) {
  throw new Error("MAKEFUN_OUTPUT_DIR is not set");
}

const root = dirname(fileURLToPath(import.meta.url));
const entryPath = join(root, ENTRY_NAME);
const bytes = readFileSync(entryPath);

const sha256 = createHash("sha256").update(bytes).digest("hex");
if (sha256 !== EXPECTED_SHA256) {
  throw new Error(
    `entry sha256 mismatch: got ${sha256}, expected ${EXPECTED_SHA256}`,
  );
}
if (bytes.length !== EXPECTED_LENGTH) {
  throw new Error(
    `entry length mismatch: got ${bytes.length}, expected ${EXPECTED_LENGTH}`,
  );
}

// Extended self-check (revision): parse the JPEG SOF marker and require
// the entry to actually be 1024x1024, not just the right hash/length.
function jpegDimensions(buf: Buffer): { width: number; height: number } {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) {
    throw new Error("entry is not a JPEG (missing SOI marker)");
  }
  let off = 2;
  while (off + 3 < buf.length) {
    if (buf[off] !== 0xff) {
      throw new Error("bad JPEG marker while scanning for SOF");
    }
    const marker = buf[off + 1];
    if (marker === 0xda) break; // SOS — no SOF found before image data
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return {
        height: buf.readUInt16BE(off + 5),
        width: buf.readUInt16BE(off + 7),
      };
    }
    off += 2 + buf.readUInt16BE(off + 2);
  }
  throw new Error("JPEG SOF marker not found");
}
const dims = jpegDimensions(bytes);
if (dims.width !== 1024 || dims.height !== 1024) {
  throw new Error(
    `entry dimensions ${dims.width}x${dims.height}, expected 1024x1024`,
  );
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, ENTRY_NAME), bytes);

const dossier = {
  title: "The World in One Page — 25 November 2026",
  date: "25 November 2026",
  entry: ENTRY_NAME,
  sha256: EXPECTED_SHA256,
  bytes: EXPECTED_LENGTH,
  width: 1024,
  height: 1024,
  stories: 16,
  regions: 6,
};
writeFileSync(join(outDir, "dossier.json"), JSON.stringify(dossier, null, 2) + "\n");

// Read-back self-check (revision): re-read what was written and re-verify
// both files, so a silent write failure or truncation cannot pass.
const written = readFileSync(join(outDir, ENTRY_NAME));
if (
  createHash("sha256").update(written).digest("hex") !== EXPECTED_SHA256 ||
  written.length !== EXPECTED_LENGTH
) {
  throw new Error(
    "read-back self-check failed: written entry does not match pinned hash/length",
  );
}
const dossierBack = JSON.parse(
  readFileSync(join(outDir, "dossier.json"), "utf8"),
);
if (
  dossierBack.sha256 !== EXPECTED_SHA256 ||
  dossierBack.bytes !== EXPECTED_LENGTH
) {
  throw new Error(
    "read-back self-check failed: dossier.json does not pin the entry hash/length",
  );
}

console.log(
  `wrote ${ENTRY_NAME} (${bytes.length} bytes, sha256 ${sha256}) + dossier.json`,
);
