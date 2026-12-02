import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";
import sharp from "sharp";

const profile = "https://www.instagram.com/urban_culture_242/";
const directory = new URL("../assets/instagram/", import.meta.url);
const manifest = new URL("feed.json", directory);
const postLimit = 12;
const refresh = process.argv.includes("--refresh");

async function readManifest() {
  try {
    return await readFile(manifest, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return "[]";
  }
}

async function save(file, body) {
  const temporary = new URL(file.pathname + "." + process.pid + ".tmp", file);
  await writeFile(temporary, body);
  await rename(temporary, file);
}

function postTitle(caption, id) {
  const label = caption.match(/[“”«]([^“”«»]{1,100})[“”»]/u)?.[1]?.trim();
  const artist = caption.match(/@[a-z\d_.]+/i)?.[0];
  if (label) return [label, artist].filter(Boolean).join(" · ");
  const text = caption.split("\n").find(line => line.trim() && !line.includes("📍"))?.trim();
  return text?.split(/\s+/u).slice(0, 10).join(" ").slice(0, 100) || "Instagram · " + id;
}

function validImage(raw) {
  if (!raw) return false;
  const url = new URL(raw);
  return url.protocol === "https:" && /(^|\.)(cdninstagram\.com|fbcdn\.net)$/i.test(url.hostname);
}

async function collectPosts(context) {
  const page = await context.newPage();
  try {
    const response = await page.goto(profile, { waitUntil: "domcontentloaded", timeout: 20000 });
    const links = page.locator('a[href*="/reel/"], a[href*="/p/"]');
    try {
      await links.first().waitFor({ state: "attached", timeout: 20000 });
    } catch (error) {
      if (error.name !== "TimeoutError") throw error;
      const path = new URL(page.url()).pathname;
      throw new Error(`Profil Instagram inaccessible depuis ce navigateur (HTTP ${response?.status() ?? "?"}, chemin ${path}).`);
    }
    const items = await links.evaluateAll(anchors => anchors.map(anchor => ({
      url: anchor.href,
      image: anchor.querySelector("img")?.src,
      alt: anchor.querySelector("img")?.alt || "",
    })));
    const unique = new Map();
    for (const item of items) {
      const link = new URL(item.url);
      const match = link.pathname.match(/^\/(?:[\w.]+\/)?(p|reel)\/([\w-]+)\/?$/);
      if (link.origin !== "https://www.instagram.com" || !match) continue;
      const [, kind, id] = match;
      unique.set(id, { id, kind, url: link.origin + link.pathname, image: item.image, alt: item.alt });
    }
    return [...unique.values()].slice(0, postLimit);
  } finally {
    await page.close();
  }
}

async function reelPoster(context, id) {
  const page = await context.newPage();
  try {
    await page.goto("https://www.instagram.com/reel/" + id + "/embed/", {
      waitUntil: "domcontentloaded", timeout: 14000,
    });
    const video = page.locator("video").first();
    await video.waitFor({ state: "attached", timeout: 5000 });
    return await video.evaluate(element => element.poster);
  } catch {
    return null;
  } finally {
    await page.close();
  }
}

async function readPost(context, post, cached) {
  const file = new URL(post.id + ".webp", directory);
  if (!refresh && cached && await stat(file).catch(() => null)) return cached;

  const page = await context.newPage();
  let details;
  try {
    await page.goto(post.url, { waitUntil: "domcontentloaded", timeout: 20000 });
    await page.locator("main time, article time").first().waitFor({ state: "attached", timeout: 5000 }).catch(() => {});
    details = await page.evaluate(() => ({
      image: document.querySelector('meta[property="og:image"]')?.content,
      description: document.querySelector('meta[name="description"]')?.content,
      date: document.querySelector("main time, article time")?.dateTime,
    }));
  } finally {
    await page.close();
  }

  const caption = details.description?.match(/:\s*"([\s\S]+)"\.?\s*$/)?.[1] || "";
  const displayedDate = post.alt.match(/\bon ([a-z]+ \d{1,2}, \d{4})/i)?.[1];
  const date = displayedDate && Date.parse(displayedDate + " UTC");
  const poster = post.kind === "reel" ? await reelPoster(context, post.id) : null;
  for (const image of new Set([poster, details.image, post.image])) {
    if (!validImage(image)) continue;
    try {
      const response = await fetch(image, { signal: AbortSignal.timeout(12000) });
      if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) continue;
      const bytes = Buffer.from(await response.arrayBuffer());
      const cover = await sharp(bytes).rotate().resize({
        width: 1440, height: 1500, fit: "inside", withoutEnlargement: true,
      }).webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
      if (Math.min(cover.info.width, cover.info.height) < 240) continue;
      await save(file, cover.data);
      return {
        id: post.id,
        kind: post.kind,
        url: post.url,
        title: postTitle(caption, post.id),
        date: details.date || (date ? new Date(date).toISOString() : ""),
        width: cover.info.width,
        height: cover.info.height,
        photo: post.kind === "p" && !/video by|vidéo d[eé]/i.test(post.alt),
        people: /\b(?:personne|person|people|selfie)\b/i.test(post.alt),
      };
    } catch {
      // A profile thumbnail can still be available when the full cover fails.
    }
  }
  throw new Error("Visuel Instagram introuvable pour " + post.id);
}

async function sync() {
  await mkdir(fileURLToPath(directory), { recursive: true });
  const original = await readManifest();
  const previous = JSON.parse(original);
  const oldIndex = new Map(previous.map(post => [post.id, post]));
  const channel = process.env.INSTAGRAM_CHROMIUM_CHANNEL || undefined;
  const browser = await chromium.launch({ channel, headless: true });
  try {
    const context = await browser.newContext({ locale: "fr-FR" });
    const discovered = await collectPosts(context);
    const fresh = [];
    for (let index = 0; index < discovered.length; index += 3) {
      const batch = await Promise.allSettled(
        discovered.slice(index, index + 3).map(post => readPost(context, post, oldIndex.get(post.id)))
      );
      for (const entry of batch) {
        if (entry.status === "fulfilled") fresh.push(entry.value);
        else console.warn(entry.reason.message);
      }
    }
    if (fresh.length < 5) throw new Error("Instagram a fourni moins de cinq visuels utilisables.");
    const fallback = fresh.length === postLimit ? [] : previous.filter(post => !fresh.some(item => item.id === post.id));
    const next = [...fresh, ...fallback]
      .sort((left, right) => right.date.localeCompare(left.date))
      .slice(0, postLimit);
    const body = JSON.stringify(next, null, 2) + "\n";
    if (body !== original) await save(manifest, body);
    console.log(fresh.length + " publications Instagram vérifiées.");
  } finally {
    await browser.close();
  }
}

const watch = process.argv.includes("--watch");
do {
  try {
    await sync();
  } catch (error) {
    console.error("Flux Instagram conservé. " + error.message);
    if (!watch) process.exitCode = 1;
  }
  if (watch) await delay(30 * 60_000);
} while (watch);
