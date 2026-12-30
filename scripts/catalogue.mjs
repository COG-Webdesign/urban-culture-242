import { stat } from "node:fs/promises";

export const publicUrl = "https://cog-webdesign.github.io/urban-culture-242/";
const root = new URL("../", import.meta.url);

export function validDate(day) {
  const date = typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && new Date(day);
  if (!date || !Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== day) {
    throw new Error("Date invalide : " + day);
  }
  return day;
}

function required(item, keys) {
  for (const key of keys) {
    if (typeof item?.[key] !== "string" || !item[key].trim()) {
      throw new Error("Champ manquant : " + key + " · " + (item?.slug || item?.title || "contenu"));
    }
  }
}

function external(url) {
  if (!/^https:\/\//.test(url)) throw new Error("Adresse HTTPS attendue : " + url);
  return new URL(url);
}

async function cover(path) {
  if (path.startsWith("https://")) return external(path);
  if (!/^assets\/[a-zA-Z0-9._/-]+$/.test(path) || path.split("/").includes("..") ||
      !(await stat(new URL(path, root)).catch(() => null))?.isFile()) {
    throw new Error("Visuel introuvable : " + path);
  }
}

function published(items, dateField, today) {
  const slugs = new Set(["index"]);
  return items.filter(item => {
    const { slug, status = "published", publishOn } = item;
    if (typeof slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slugs.has(slug)) {
      throw new Error("Identifiant invalide ou en double : " + slug);
    }
    slugs.add(slug);
    if (!["published", "draft"].includes(status)) throw new Error("Statut invalide : " + slug);
    if (publishOn !== undefined) validDate(publishOn);
    return status === "published" && validDate(item[dateField]) <= today && (!publishOn || publishOn <= today);
  });
}

function paragraphs(items) {
  if (!Array.isArray(items) || !items.length || items.some(text => typeof text !== "string" || !text.trim())) {
    throw new Error("Paragraphe manquant.");
  }
}

export async function catalogue(stories, issues, today) {
  validDate(today);
  const articles = published(stories.articles, "date", today);
  const editions = published(issues.editions, "start", today);
  const slugs = new Set(articles.map(a => a.slug));
  required(stories, ["author", "featured"]);
  for (const slug of [stories.featured, ...(stories.homeSpotlights || [])]) {
    if (!slugs.has(slug)) throw new Error("Sujet d’accueil absent ou non publié : " + slug);
  }
  for (const a of articles) {
    required(a, ["category", "brand", "format", "title", "description", "place", "dateLabel", "cover", "coverAlt", "credit"]);
    await cover(a.cover);
    required(a.video, ["url", "label", "provider"]);
    const url = external(a.video.url);
    const youtube = a.video.provider === "youtube" && url.origin === "https://www.youtube.com" &&
      url.pathname === "/watch" && /^[\w-]{11}$/.test(url.searchParams.get("v") || "");
    const instagram = a.video.provider === "instagram" && url.origin === "https://www.instagram.com" &&
      /^\/(?:[\w.]+\/)?(?:p|reel)\/[\w-]+\/?$/.test(url.pathname);
    if ((!youtube && !instagram) || (a.excerptSeconds !== undefined &&
        (!youtube || !Number.isSafeInteger(a.excerptSeconds) || a.excerptSeconds < 1))) {
      throw new Error("Vidéo invalide : " + a.slug);
    }
    if (a.chapters?.length) {
      for (const chapter of a.chapters) {
        required(chapter, ["title"]);
        paragraphs(chapter.paragraphs);
      }
    } else paragraphs(a.paragraphs);
    for (const source of a.sources) {
      required(source, ["label", "url"]);
      external(source.url);
    }
    for (const slug of a.related || []) {
      if (!slugs.has(slug) || slug === a.slug) throw new Error("Sujet associé invalide : " + slug);
    }
  }
  for (const issue of editions) {
    required(issue, ["format", "period", "title", "description"]);
    if (!["month", "week"].includes(issue.format) || issue.start > validDate(issue.end) || !issue.sections.length) {
      throw new Error("Édition invalide : " + issue.slug);
    }
    required(issue.cover, ["path", "alt", "credit"]);
    await cover(issue.cover.path);
    for (const section of issue.sections) {
      required(section, ["theme", "title"]);
      paragraphs(section.paragraphs);
      if (issue.format === "week" || section.date !== undefined) {
        const date = validDate(section.date);
        if (issue.format === "week" && (date < issue.start || date > issue.end)) {
          throw new Error("Publication hors de la semaine : " + section.title);
        }
      }
      section.links = section.links.filter(link => {
        required(link, ["label", "url"]);
        const target = link.url.match(/^articles\/([a-z0-9-]+)\.html$/);
        if (!target) {
          if (!link.url.startsWith("assets/")) external(link.url);
          return true;
        }
        if (slugs.has(target[1])) return true;
        if (link.optional === true) return false;
        throw new Error("Lien vers un article absent : " + link.url);
      });
      if (!section.links.length) throw new Error("Source manquante : " + section.title);
      for (const link of section.links) if (link.url.startsWith("assets/")) await cover(link.url);
    }
  }
  return { stories: { ...stories, articles }, issues: { editions } };
}
