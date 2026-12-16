/**
 * Prepare local commodity photographs for Vite's public asset pipeline.
 * Source images stay in /Images; a clean copy is placed in /public/Images
 * before dev/build so Vite serves them from /Images/... in every environment.
 */
import { cpSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveId } from "./commodity-image-map.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceImages = resolve(root, "Images");
const publicDir = resolve(root, "public");
const publicImages = resolve(publicDir, "Images");
const sourceManifest = resolve(root, "commodity-image-manifest.json");
const publicManifest = resolve(publicDir, "commodity-image-manifest.json");

// Workers Builds injects the exact commit being built. Embed it into the Worker
// bundle so the public API can distinguish the Cloudflare release from its
// Vercel live-price origin (which may intentionally deploy independently).
const workersCommitSha = process.env.WORKERS_CI_COMMIT_SHA || "";
let gitCommitSha = "";
try {
  // Workers Builds may omit its documented commit variable in some build
  // configurations. The checked-out repository HEAD is the authoritative
  // commit for this build and is available even when CI metadata is absent.
  gitCommitSha = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
} catch {
  // Local source archives may not include .git metadata.
}
const candidateCommitSha =
  workersCommitSha ||
  process.env.GITHUB_SHA ||
  process.env.VERCEL_GIT_COMMIT_SHA ||
  gitCommitSha;
const buildCommitSha = /^[a-f0-9]{40}$/i.test(candidateCommitSha)
  ? candidateCommitSha.toLowerCase()
  : null;
if (process.env.WORKERS_CI === "1" && !buildCommitSha) {
  throw new Error(
    "Workers Builds could not determine the checked-out commit SHA. " +
      "Check WORKERS_CI_COMMIT_SHA or ensure Git metadata is available during the build.",
  );
}
writeFileSync(
  resolve(root, "cloudflare/build-info.generated.ts"),
  "export const WORKER_BUILD_COMMIT_SHA: string | null = " +
    JSON.stringify(buildCommitSha) +
    ";\n",
);


if (!existsSync(sourceImages)) {
  throw new Error("Commodity image source directory is missing: " + sourceImages);
}
const manifest = JSON.parse(readFileSync(sourceManifest, "utf8"));
const unavailable = (manifest.commodities || []).filter((item) =>
  item.status !== "available" || !item.image || !existsSync(resolve(sourceImages, item.image))
);
if (unavailable.length) {
  throw new Error("Commodity image verification failed: " + unavailable.map((item) => item.id).join(", "));
}
for (const [label, expected] of [["Aloo", "potato"], ["Baingan", "brinjal"], ["Kheera", "cucumber"], ["Tinda", "tinda"], ["Round gourd", "tinda"], ["टिंडा", "tinda"]]) {
  if (resolveId(label) !== expected) {
    throw new Error("Commodity alias verification failed for " + label);
  }
}
mkdirSync(publicDir, { recursive: true });
cpSync(sourceImages, publicImages, { recursive: true, force: true });
if (existsSync(sourceManifest)) {
  copyFileSync(sourceManifest, publicManifest);
}

// Vite only publishes files from /public. Keep root-level SEO files available
// in the production dist directory so /robots.txt and /sitemap.xml do not 404.
for (const filename of ["robots.txt", "sitemap.xml", "openapi.json", "llms.txt", "docs/api.md"]) {
  const source = resolve(root, filename);
  if (!existsSync(source)) {
    throw new Error("Required public documentation/SEO file is missing: " + source);
  }
  const destination = resolve(publicDir, filename);
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(source, destination);
}

console.log("[Rate-GPT] Verified " + manifest.commodities.length + " commodity photos and prepared public assets.");
