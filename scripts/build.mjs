import { mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { catalogue } from "./catalogue.mjs";
import { renderArticles } from "./render-articles.mjs";
import { renderEditions } from "./render-editions.mjs";
import { renderInstagram, validateFeed } from "./render-instagram.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const json = async path => JSON.parse(await readFile(join(root, path), "utf8"));
const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Brazzaville" }).format(new Date());

async function validatePages(pages, feedFiles) {
  const ids = new Map();
  for (const [file, html] of pages) {
    const anchors = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
    if (new Set(anchors).size !== anchors.length) throw new Error("Ancre en double dans " + file);
    ids.set(file, new Set(anchors));
  }
  for (const [file, html] of pages) {
    for (const [, link] of html.matchAll(/\s(?:href|src|data-source)="([^"]*)"/g)) {
      if (link.startsWith("https://")) continue;
      const [path, anchor] = link.split("#");
      const target = path ? relative(root, resolve(root, dirname(file), path)) : file;
      const name = target || "index.html";
      if (feedFiles.has(name) && !anchor) continue;
      if (name.startsWith("assets/") && !anchor && (await stat(join(root, name)).catch(() => null))?.isFile()) continue;
      if (!pages.has(name) || (anchor && !ids.get(name).has(anchor))) {
        throw new Error("Lien introuvable dans " + file + " : " + link);
      }
    }
  }
}

export async function render(feedRoot = root) {
  const data = await catalogue(await json("content/articles.json"), await json("content/editions.json"), today);
  const pages = new Map();
  const template = await readFile(join(root, "index.html"), "utf8");
  const stories = renderArticles(data.stories, template, pages);
  const index = renderEditions(data.issues, stories, pages, today);
  const feed = JSON.parse(await readFile(join(feedRoot, "assets/instagram/feed.json"), "utf8"));
  validateFeed(feed);
  const feedFiles = new Set(feed.map(post => "assets/instagram/" + post.id + ".webp"));
  for (const path of feedFiles) {
    if (!(await stat(join(feedRoot, path))).isFile()) throw new Error("Visuel Instagram absent : " + path);
  }
  pages.set("index.html", renderInstagram(index, feed));
  await validatePages(pages, feedFiles);
  return { ...data, pages };
}

// Only generated HTML belongs to the build. Preserve unrelated files, even in a rollback.
export async function install(pages, target = root) {
  const obsolete = [];
  for (const dir of ["articles", "rendez-vous"]) {
    const files = await readdir(join(target, dir)).catch(error => {
      if (error.code !== "ENOENT") throw error;
      return [];
    });
    for (const name of files) {
      const file = join(dir, name);
      if (!name.endsWith(".html") || pages.has(file)) continue;
      const previous = await readFile(join(target, file), "utf8");
      if (previous.includes('<body class="story-page">')) obsolete.push(file);
    }
  }
  const stage = await mkdtemp(join(target, ".build-"));
  const changes = [];
  let keepBackup = false;
  try {
    for (const [file, body] of pages) {
      const dest = join(stage, "new", file);
      await mkdir(dirname(dest), { recursive: true });
      await writeFile(dest, body);
    }
    for (const file of [...pages.keys(), ...obsolete]) {
      const to = join(target, file);
      const backup = join(stage, "old", file);
      await mkdir(dirname(to), { recursive: true });
      await mkdir(dirname(backup), { recursive: true });
      let old = true;
      try {
        await rename(to, backup);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        old = false;
      }
      changes.push({ to, backup, old });
      if (pages.has(file)) await rename(join(stage, "new", file), to);
    }
  } catch (failure) {
    try {
      for (const { to, backup, old } of changes.reverse()) {
        if (old) await rename(backup, to);
        else await rm(to, { force: true });
      }
    } catch (error) {
      keepBackup = true;
      throw new AggregateError([failure, error], "Sauvegarde conservée dans " + stage);
    }
    throw failure;
  } finally {
    if (!keepBackup) await rm(stage, { recursive: true, force: true });
  }
}

export async function build() {
  const { pages } = await render();
  await install(pages);
  console.log(pages.size + " pages vérifiées et générées.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await build();
