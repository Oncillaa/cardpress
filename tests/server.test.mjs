import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import readline from "node:readline";
test("the Pages-like entry serves only explicit app assets and accepts GET/HEAD", async (t) => {
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: new URL("../", import.meta.url),
    env: { ...process.env, PORT: "0", BASE_PATH: "/apps/cardpress/" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  t.after(() => child.kill());
  const rl = readline.createInterface({ input: child.stdout });
  t.after(() => rl.close());
  const [url] = await once(rl, "line");
  for (const path of [
    "",
    "styles.css",
    "src/app.mjs",
    "src/locale.mjs",
    "src/core.mjs",
    "src/print.mjs",
    "assets/mark.svg",
  ]) {
    const r = await fetch(url + path);
    assert.equal(r.status, 200);
    assert.ok((await r.text()).length > 100);
  }
  assert.equal((await fetch(url + "README.md")).status, 404);
  assert.equal((await fetch(url, { method: "HEAD" })).status, 200);
  assert.equal((await fetch(url, { method: "POST" })).status, 405);
});
