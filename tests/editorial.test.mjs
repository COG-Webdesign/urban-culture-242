import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { catalogue } from "../scripts/catalogue.mjs";
import { render } from "../scripts/build.mjs";
import { postTitle } from "../scripts/instagram-title.mjs";
import { renderInstagram, validateFeed } from "../scripts/render-instagram.mjs";

const root = new URL("../", import.meta.url);
const read = async name => JSON.parse(await readFile(new URL("content/" + name + ".json", root), "utf8"));
const source = await read("articles");
const archive = await read("editions");
const check = (stories = structuredClone(source), issues = structuredClone(archive)) =>
  catalogue(stories, issues, "2090-12-30");

test("génération, liens internes, partage et absence de doublons", async () => {
  const { pages, stories, issues } = await render();
  assert.equal(pages.size, stories.articles.length + issues.editions.length + 2);
  for (const [name, html] of pages) {
    assert.match(html, /rel="canonical" href="https:\/\//, name);
    assert.match(html, /property="og:url" content="https:\/\//, name);
    if (name.startsWith("articles/")) assert.match(html, /property="og:image" content="https:\/\//, name);
  }
});

test("titres Instagram entre guillemets typographiques, identiques ou droits", () => {
  for (const pair of ["“”", "““", "«»", '""']) {
    assert.equal(postTitle("@artiste présente " + pair[0] + " Mon titre " + pair[1], "id"), "Mon titre · @artiste");
  }
  assert.equal(postTitle("un deux trois quatre cinq six sept huit neuf dix onze douze", "id"),
    "un deux trois quatre cinq six sept huit neuf dix onze douze");
});

test("flux statique daté, titres échappés et emplacements de Reels inutilisés masqués", async () => {
  const posts = JSON.parse(await readFile(new URL("assets/instagram/feed.json", root), "utf8"));
  const template = await readFile(new URL("index.html", root), "utf8");
  const photos = posts.map(p => ({ ...p, kind: "p", url: p.url.replace("/reel/", "/p/") }));
  photos[0].title = 'Annonce </script> & "invités"';
  validateFeed(photos);
  const html = renderInstagram(template, photos);
  assert.ok(html.includes('Annonce &lt;/script&gt; &amp; &quot;invités&quot;'));
  assert.equal(html.match(/<li hidden>\s*<a class="instagram-reel-link"/g).length, 3);
  const snapshot = JSON.parse(html.match(/id="instagram-snapshot">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(snapshot, photos);
  assert.throws(() => validateFeed(photos.slice(0, 4)));
  assert.throws(() => validateFeed([...photos.slice(1), photos[1]]));
  photos[0].url = "https://example.org/";
  assert.throws(() => validateFeed(photos));
});

test("identifiant dupliqué, couverture absente, date invalide et lien périmé refusés", async () => {
  const stories = structuredClone(source);
  stories.articles.push(stories.articles[0]);
  await assert.rejects(check(stories), /double/);
  stories.articles.pop();
  stories.articles[0].cover = "assets/absente.webp";
  await assert.rejects(check(stories), /Visuel/);
  const issues = structuredClone(archive);
  const section = issues.editions.find(e => e.format === "week").sections[0];
  const date = section.date;
  delete section.date;
  await assert.rejects(check(undefined, issues), /Date/);
  section.date = date;
  section.links.push({ label: "Ancien sujet", url: "articles/absent.html" });
  await assert.rejects(check(undefined, issues), /article absent/);
});

test("un brouillon et une édition future restent absents du catalogue exportable", async () => {
  const issues = structuredClone(archive);
  const count = issues.editions.length;
  issues.editions.push({ ...issues.editions[0], slug: "futur", start: "2091-01-01", end: "2091-01-31" },
    { ...issues.editions[0], slug: "brouillon", status: "draft" },
    { ...issues.editions[0], slug: "programme", publishOn: "2091-02-01" });
  const result = await check(undefined, issues);
  assert.equal(result.issues.editions.length, count);
});

test("échec sans écriture partielle, retrait et régénération reproductible", async t => {
  const dir = await mkdtemp(join(tmpdir(), "uc242-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const path of ["assets", "content", "scripts", "index.html"]) {
    await cp(new URL(path, root), join(dir, path), { recursive: true });
  }
  const run = () => execFileSync(process.execPath, ["scripts/build.mjs"], { cwd: dir, stdio: "pipe" });
  const stories = structuredClone(source);
  const sample = { ...stories.articles[0], slug: "essai-retrait", title: "Test de retrait" };
  stories.articles.push(sample);
  const save = () => writeFile(join(dir, "content/articles.json"), JSON.stringify(stories));
  await save();
  run();
  const home = () => readFile(join(dir, "index.html"), "utf8");
  const first = () => readFile(join(dir, "articles", stories.articles[0].slug + ".html"), "utf8");
  const before = [await first(), await home()];
  assert.match(before[1], /essai-retrait.html/);
  stories.articles[0].title += " MODIFIÉ";
  sample.related = ["introuvable"];
  await save();
  assert.throws(run);
  assert.deepEqual([await first(), await home()], before);
  stories.articles.pop();
  await save();
  run();
  assert.ok(!(await readdir(join(dir, "articles"))).includes("essai-retrait.html"));
  const after = await home();
  assert.doesNotMatch(after, /essai-retrait.html/);
  run();
  assert.equal(await home(), after);
});
