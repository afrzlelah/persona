import { gzipSync } from "node:zlib";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const distDir = path.resolve(".next");
const budgetBytes = 150 * 1024;
const routes = [
  { name: "Hari Ini", manifest: "server/app/(app)/today/page_client-reference-manifest.js" },
  { name: "Inbox", manifest: "server/app/(app)/inbox/page_client-reference-manifest.js" },
];

const buildManifest = JSON.parse(await readFile(path.join(distDir, "build-manifest.json"), "utf8"));
let failed = false;

for (const route of routes) {
  const manifest = await readFile(path.join(distDir, route.manifest), "utf8");
  const pageChunks = [...manifest.matchAll(/p0\+"([^"/]+\.js)"/g)].map((match) => `static/chunks/${match[1]}`);
  const files = [...new Set([...(buildManifest.rootMainFiles ?? []), ...pageChunks])];
  const gzipBytes = await Promise.all(files.map(async (file) => {
    const absolutePath = path.join(distDir, file);
    await stat(absolutePath);
    return gzipSync(await readFile(absolutePath)).byteLength;
  })).then((values) => values.reduce((sum, value) => sum + value, 0));
  const sizeKb = (gzipBytes / 1024).toFixed(1);
  console.log(`${route.name}: ${sizeKb} KB gzip / 150 KB`);
  if (gzipBytes >= budgetBytes) {
    console.error(`${route.name} melebihi anggaran JavaScript awal ${budgetBytes} byte.`);
    failed = true;
  }
}

if (failed) process.exitCode = 1;
