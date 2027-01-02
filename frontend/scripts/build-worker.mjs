import { readFile, readdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const dist = process.argv[2] || "dist";
const assets = (await readdir(dist + "/assets")).sort().map((name) => "/assets/" + name);
const files = [
    "/index.html",
    "/privacy.html",
    "/registration.html",
    "/favicon.svg",
    "/manifest.webmanifest",
    "/icon-192.png",
    "/icon-512.png",
    ...assets,
];
const template = await readFile("scripts/worker.template.js", "utf8");
const hash = createHash("sha256").update(template).update(JSON.stringify(files));
for (const file of files) hash.update(await readFile(dist + file));
const cache = "gymtracker-shell-" + hash.digest("hex").slice(0, 16);
await writeFile(
    dist + "/sw.js",
    template.replace("__CACHE__", JSON.stringify(cache)).replace("__FILES__", JSON.stringify(files)),
);
