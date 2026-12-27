/** A registry for our own packages on this computer, so that they are installed by name, as they will be from npm. */
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";

/** Its address, for `@parergon:registry=` in an .npmrc. It is a program of its own, as `npm install` is waited for. */
export async function registry(folder, packages) {
  const list = join(folder, "registry.json");
  writeFileSync(list, JSON.stringify(packages));
  const server = spawn(process.execPath, [import.meta.filename, list], { stdio: ["ignore", "pipe", "inherit"] });
  const url = await new Promise((r) => server.stdout.once("data", (d) => r(String(d).trim())));
  return { url, stop: () => server.kill() };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const packages = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const server = createServer((request, response) => {
    const path = decodeURIComponent(request.url).slice(1);
    const file = packages.find((p) => basename(p.file) === path);
    if (file) return void response.end(readFileSync(file.file));
    const p = packages.find((one) => one.name === path);
    if (!p) return void response.writeHead(404).end("{}");
    const dist = { tarball: `http://${request.headers.host}/${basename(p.file)}`, integrity: p.integrity };
    response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ name: p.name, "dist-tags": { alpha: p.version }, versions: { [p.version]: { ...p.manifest, dist } } }));
  });
  server.listen(Number(process.env.PORT ?? 0), "127.0.0.1", () => console.log(`http://127.0.0.1:${server.address().port}/`));
}
