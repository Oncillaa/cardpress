/** Assemble only our own named ESM modules in dependency order. No runtime bundler. */
import fs from "node:fs/promises";
import { createHash } from "node:crypto";
const root = new URL("../", import.meta.url),
  read = (p) => fs.readFile(new URL(p, root), "utf8");
const parts = ["const modules = Object.create(null);"],
  complete = new Set();
for (const name of ["core", "locale", "print", "app"]) {
  const exports = [];
  let text = (await read("src/" + name + ".mjs"))
    .replace(
      /^import\s*\{([\w\s,]*)\}\s*from\s*["']\.\/([\w-]+)\.mjs["'];?\s*/gm,
      (_raw, spec, dep) => {
        if (!complete.has(dep))
          throw Error("Unknown or unordered import: " + dep);
        const names = spec
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s) => {
            const match = s.match(/^(\w+)(?:\s+as\s+(\w+))?$/);
            if (!match) throw Error("Unsupported import: " + s);
            return match[1] + (match[2] ? ":" + match[2] : "");
          });
        return (
          "const {" +
          names.join(",") +
          "} = modules[" +
          JSON.stringify(dep) +
          "];\n"
        );
      },
    )
    .replace(
      /^export\s+((?:async\s+)?(?:function|const|class)\s+(\w+))/gm,
      (_raw, decl, id) => {
        exports.push(id);
        return decl;
      },
    );
  if (
    /^\s*(?:import|export)\s+(?:\{|const|function|\*|default|[a-zA-Z]+\s+from)/m.test(
      text,
    )
  )
    throw Error("Unsupported module declaration in " + name);
  parts.push(
    "modules[" +
      JSON.stringify(name) +
      "] = (()=>{\n" +
      text +
      "\nreturn Object.freeze({" +
      exports.join(",") +
      "});\n})();",
  );
  complete.add(name);
}
const js = parts.join("\n").replace(/<\/script/gi, "<\\/script");
const digest = createHash("sha256").update(js).digest("base64");
const mark =
  "data:image/svg+xml;base64," +
  Buffer.from(await read("assets/mark.svg")).toString("base64");
const css = await read("styles.css"),
  license = await read("LICENSE");
const html = (await read("index.html"))
  .replace(
    /<!doctype html>/i,
    () => "<!doctype html>\n<!--\n" + license + "\n-->",
  )
  .replaceAll("./assets/mark.svg", mark)
  .replace(
    /<link\b(?=[^>]+rel=["']stylesheet["'])[^>]*>/i,
    () => "<style>" + css + "</style>",
  )
  .replace("script-src 'self'", "script-src 'sha256-" + digest + "'")
  .replace("style-src 'self' 'unsafe-inline'", "style-src 'unsafe-inline'")
  .replace("img-src 'self'", "img-src data:")
  .replace(
    /<script\b(?=[^>]+src=["']\.\/src\/app\.mjs["'])[^>]*>\s*<\/script>/i,
    () => '<script type="module">' + js + "</script>",
  );
if (
  !html.includes('<script type="module">' + js + "</script>") ||
  !html.includes("<style>" + css + "</style>")
)
  throw Error("Portable generation incomplete.");
await fs.mkdir(new URL("dist/", root), { recursive: true });
await fs.writeFile(new URL("dist/CardPress.html", root), html);
console.log("dist/CardPress.html · " + Buffer.byteLength(html) + " bytes");
