import { access, readFile, rename, writeFile } from "node:fs/promises";
import sharp from "sharp";

const directory = new URL("../assets/instagram/", import.meta.url);
const manifest = new URL("feed.json", directory);
const accountName = "urban_culture_242";
const graph = "https://graph.instagram.com/v27.0/";
const token = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
const apifyToken = process.env.APIFY_TOKEN?.trim();
const limit = 12;

async function graphRequest(path, fields) {
  const url = new URL(path, graph);
  url.search = new URLSearchParams({ fields, access_token: token });
  if (path.endsWith("/media")) url.searchParams.set("limit", String(limit));
  const response = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: "error" });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result || result.error) {
    const code = result?.error?.code;
    throw new Error(`Requête Meta refusée (HTTP ${response.status}${Number.isInteger(code) ? ", code " + code : ""}).`);
  }
  return result;
}

async function metaMedia() {
  const identity = await graphRequest("me", "user_id,username");
  const account = identity.data?.[0] ?? identity;
  const accountId = String(account.user_id ?? account.id);
  if (account.username?.toLowerCase() !== accountName || !/^\d+$/.test(accountId)) {
    throw new Error("Le jeton Meta ne correspond pas au compte @urban_culture_242.");
  }

  const media = await graphRequest(accountId + "/media",
    "caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp");
  if (!Array.isArray(media.data)) throw new Error("La liste des publications Meta est absente.");
  return media.data;

}

async function apifyMedia() {
  const url = new URL("https://api.apify.com/v2/acts/apify~instagram-post-scraper/run-sync-get-dataset-items");
  url.searchParams.set("maxTotalChargeUsd", "0.02");
  url.searchParams.set("timeout", "90");
  const resultsLimit = 10;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + apifyToken,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ username: [accountName], resultsLimit, skipPinnedPosts: true }),
    signal: AbortSignal.timeout(105000),
    redirect: "error",
  });
  if (!response.ok) throw new Error(`Requête Apify refusée (HTTP ${response.status}).`);
  const result = await response.json().catch(() => null);
  if (!Array.isArray(result)) throw new Error("La liste des publications Apify est absente.");

  return result.filter(item => typeof item?.ownerUsername === "string" &&
    item.ownerUsername.toLowerCase() === accountName
  ).slice(0, resultsLimit).map(item => ({
    permalink: item.url,
    timestamp: item.timestamp,
    caption: item.caption,
    media_type: item.type === "Video" || item.productType === "clips" ? "VIDEO" : "IMAGE",
    media_product_type: item.productType === "clips" ? "REELS" : undefined,
    media_url: item.displayUrl,
    thumbnail_url: item.displayUrl,
  }));
}

function readMedia(item) {
  if (typeof item.permalink !== "string") return null;
  if (!URL.canParse(item.permalink)) return null;
  const permalink = new URL(item.permalink);
  const match = permalink?.pathname.match(/^\/(?:[\w.]+\/)?(p|reel)\/([\w-]+)\/?$/);
  const date = Date.parse(item.timestamp);
  if (permalink?.origin !== "https://www.instagram.com" || !match || !Number.isFinite(date)) return null;

  const [, linkKind, id] = match;
  const kind = item.media_product_type === "REELS" ? "reel" : linkKind;
  const caption = typeof item.caption === "string" ? item.caption : "";
  const quoted = caption.match(/[“«]([^”»]{1,100})[”»]/u)?.[1]?.trim();
  const firstLine = caption.split("\n").find(line => line.trim() && !line.includes("📍"))?.trim();
  const title = quoted || firstLine?.split(/\s+/u).slice(0, 10).join(" ").slice(0, 100) || "Instagram · " + id;

  return {
    id,
    kind,
    url: `https://www.instagram.com/${accountName}/${kind}/${id}/`,
    title,
    date: new Date(date).toISOString(),
    photo: item.media_type !== "VIDEO",
    image: item.media_type === "VIDEO" ? item.thumbnail_url : item.media_url,
  };
}

async function coverFor(post, old) {
  const filename = new URL(post.id + ".webp", directory);
  if (old && await access(filename).then(() => true, () => false)) {
    return { width: old.width, height: old.height, people: old.people === true };
  }

  const image = typeof post.image === "string" && URL.canParse(post.image) ? new URL(post.image) : null;
  if (image?.protocol !== "https:" || !/(^|\.)(cdninstagram\.com|fbcdn\.net)$/i.test(image.hostname)) {
    throw new Error("Visuel absent.");
  }
  const response = await fetch(image, { signal: AbortSignal.timeout(15000), redirect: "error" });
  if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) {
    throw new Error("Visuel inaccessible.");
  }
  const { data, info } = await sharp(Buffer.from(await response.arrayBuffer())).rotate()
    .resize({ width: 1440, height: 1500, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
  if (Math.min(info.width, info.height) < 240) throw new Error("Visuel trop petit.");
  return { width: info.width, height: info.height, people: false, data, filename };
}

async function update() {
  if (!apifyToken && !token) throw new Error("Le secret APIFY_TOKEN ou INSTAGRAM_ACCESS_TOKEN est requis.");
  const original = JSON.parse(await readFile(manifest, "utf8"));
  const previous = new Map(original.map(post => [post.id, post]));
  const provider = apifyToken ? "Apify" : "Meta";
  const media = apifyToken ? await apifyMedia() : await metaMedia();

  const posts = [];
  const covers = [];
  for (const item of media) {
    if (posts.length >= limit) break;
    if (!item) continue;
    const post = readMedia(item);
    if (!post || posts.some(entry => entry.id === post.id)) continue;
    try {
      const { width, height, people, data, filename } = await coverFor(post, previous.get(post.id));
      const { id, kind, url, title, date, photo } = post;
      posts.push({ id, kind, url, title, date, width, height, photo, people });
      if (data) covers.push({ id, data, filename });
    } catch {
      console.warn("Visuel indisponible pour " + post.id + ".");
    }
  }

  if (posts.length < 5) throw new Error(provider + " a fourni moins de cinq publications avec visuel.");
  const ids = new Set(posts.map(post => post.id));
  const fallback = posts.length < limit ? original.filter(post => !ids.has(post.id)) : [];
  const next = [...posts, ...fallback].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
  const publishedIds = new Set(next.map(post => post.id));
  for (const { id, data, filename } of covers) {
    if (publishedIds.has(id)) await writeFile(filename, data);
  }

  if (JSON.stringify(next) !== JSON.stringify(original)) {
    const pending = new URL("feed.json.tmp", directory);
    await writeFile(pending, JSON.stringify(next, null, 2) + "\n");
    await rename(pending, manifest);
  }
  console.log(posts.length + " publications Instagram vérifiées via " + provider + ".");
}

try {
  await update();
} catch (error) {
  console.error("Flux Instagram conservé. " + error.message);
  process.exitCode = 1;
}
