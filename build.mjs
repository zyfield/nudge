import * as esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";

const watch = process.argv.includes("--watch");
const root = process.cwd();
const dist = path.join(root, "dist");

const common = {
  bundle: true,
  target: "chrome120",
  logLevel: "info",
  sourcemap: watch ? "inline" : false,
};

const entries = [
  { entryPoints: ["src/background/index.ts"], outfile: "dist/background.js", format: "esm" },
  { entryPoints: ["src/content/index.ts"], outfile: "dist/content.js", format: "iife" },
  { entryPoints: ["src/options/options.ts"], outfile: "dist/options.js", format: "iife" },
];

// The release workflow refuses to tag a build whose versions disagree, so fail here first.
function checkVersions() {
  const read = (file) => JSON.parse(fs.readFileSync(file, "utf8")).version;
  const pkg = read("package.json");
  const manifest = read("manifest.json");
  if (pkg !== manifest) {
    throw new Error(
      `version mismatch: package.json ${pkg} != manifest.json ${manifest}`,
    );
  }
}

function copyStatic() {
  fs.mkdirSync(dist, { recursive: true });
  fs.copyFileSync("manifest.json", path.join(dist, "manifest.json"));
  fs.copyFileSync("src/options/options.html", path.join(dist, "options.html"));
  fs.copyFileSync("src/options/options.css", path.join(dist, "options.css"));
  const localesOut = path.join(dist, "_locales");
  fs.rmSync(localesOut, { recursive: true, force: true });
  fs.cpSync("_locales", localesOut, { recursive: true });
  const iconsOut = path.join(dist, "icons");
  fs.rmSync(iconsOut, { recursive: true, force: true });
  fs.mkdirSync(iconsOut, { recursive: true });
  fs.cpSync("icons", iconsOut, { recursive: true });
  if (fs.existsSync("assets/icons")) {
    fs.cpSync("assets/icons", iconsOut, { recursive: true });
  }
}

checkVersions();
copyStatic();

if (watch) {
  const contexts = await Promise.all(entries.map((e) => esbuild.context({ ...common, ...e })));
  await Promise.all(contexts.map((c) => c.watch()));
  console.log("[nudge] watching");
} else {
  for (const entry of entries) {
    await esbuild.build({ ...common, ...entry });
  }
  console.log("[nudge] build ok");
}
