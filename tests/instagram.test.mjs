import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const root = new URL("../", import.meta.url);

test("même sélection via Meta et Apify, collaborations et erreurs de collecte", async t => {
  const dir = await mkdtemp(join(tmpdir(), "uc242-collecte-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const name of ["scripts", "assets/instagram"]) {
    await cp(new URL(name, root), join(dir, name), { recursive: true });
  }
  const manifest = join(dir, "assets/instagram/feed.json");
  const original = JSON.parse(await readFile(manifest, "utf8"));
  const owner = "urban_culture_242";
  const posts = original.slice(0, 7).map((post, index) => ({
    username: owner, ownerUsername: owner, timestamp: post.date, type: "Video", media_type: "VIDEO",
    url: post.url, permalink: post.url, caption: '@artiste présente “ Titre ' + index + ' “',
  })).reverse();
  posts.unshift({ ...posts[0], username: "tiers", ownerUsername: "tiers", caption: "Compte tiers" });
  // Cover files already exist. These fixtures never use a network, credentials or an image conversion.
  const run = async (provider, data) => {
    await writeFile(join(dir, "fixture.mjs"), `
      const data = ${JSON.stringify(data)};
      globalThis.fetch = async url => {
        if (url.hostname === "api.apify.com") return Response.json(data);
        if (url.hostname !== "graph.instagram.com") throw new Error("Hôte inattendu");
        if (url.pathname.endsWith("/me")) return Response.json({ user_id: "1", username: "${owner}" });
        return Response.json({ data });
      };
    `);
    execFileSync(process.execPath, ["--import", "./fixture.mjs", "scripts/sync-instagram-api.mjs"], {
      cwd: dir, stdio: "pipe", env: { [provider]: "test" },
    });
    return JSON.parse(await readFile(manifest, "utf8"));
  };
  const apify = await run("APIFY_TOKEN", posts);
  await writeFile(manifest, JSON.stringify(original));
  const meta = await run("INSTAGRAM_ACCESS_TOKEN", posts);
  assert.deepEqual(apify, meta);
  assert.equal(meta[0].title, "Titre 0 · @artiste");
  assert.ok(meta.every(post => post.title !== "Compte tiers"));
  assert.deepEqual(meta.map(p => p.id), original.map(p => p.id));
  await assert.rejects(run("APIFY_TOKEN", posts.slice(0, 4)));
  assert.deepEqual(JSON.parse(await readFile(manifest, "utf8")), meta);
});
