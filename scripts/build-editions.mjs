import { access, mkdir, readFile, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const { editions } = JSON.parse(await readFile(new URL("content/editions.json", root), "utf8"));
const formats = {
  month: "Le rendez-vous du mois",
  week: "Les sorties de la semaine",
};
const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const archiveName = "Les rendez-vous d’Urban Culture 242";
const publicUrl = "https://cog-webdesign.github.io/urban-culture-242/";
const escape = (value) => String(value).replace(/[&<>"]/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;",
})[char]);
const relative = (path, prefix) => path.startsWith("https://") ? path : prefix + path;
const editionFile = (edition) => edition.slug + ".html";
const editionTitle = (edition) => edition.format === "month" ? edition.title : edition.period;
const ordered = [...editions].sort((a, b) => b.end.localeCompare(a.end));
const latest = Object.fromEntries(Object.keys(formats).map((format) => [
  format, ordered.find((edition) => edition.format === format),
]));
const pageUrl = (file) => "rendez-vous/" + file;

function validateDate(value) {
  const match = /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(value);
  if (!match || !Number.isFinite(match.valueOf()) || match.toISOString().slice(0, 10) !== value) {
    throw new Error("Date d’édition invalide : " + value);
  }
  return value;
}

async function validateLink(path) {
  if (typeof path !== "string" || !path.trim()) throw new Error("Lien d’édition vide.");
  if (/^https:\/\//.test(path)) {
    new URL(path);
    return;
  }
  if (!/^(assets|articles)\/[a-zA-Z0-9./_-]+$/.test(path) || path.split("/").includes("..")) {
    throw new Error("Chemin d’édition invalide : " + path);
  }
  await access(new URL(path, root));
}

const slugs = new Set(["index"]);
for (const edition of ordered) {
  if (!Object.hasOwn(formats, edition.format) || !slugPattern.test(edition.slug) || slugs.has(edition.slug)) {
    throw new Error("Format ou identifiant d’édition invalide : " + edition.slug);
  }
  slugs.add(edition.slug);
  if (validateDate(edition.start) > validateDate(edition.end) || !edition.sections.length) {
    throw new Error("Période ou contenu invalide : " + edition.slug);
  }
  await validateLink(edition.cover.path);
  for (const section of edition.sections) {
    if (section.date) {
      validateDate(section.date);
      if (edition.format === "week" && (section.date < edition.start || section.date > edition.end)) {
        throw new Error("Publication hors de la semaine : " + section.title);
      }
    }
    for (const link of section.links) await validateLink(link.url);
  }
}
if (!latest.month || !latest.week) throw new Error("Une édition de chaque rendez-vous est nécessaire.");

function documentHtml({ title, description, file, cover, content }) {
  const url = new URL(pageUrl(file), publicUrl).href;
  return `<!doctype html>
<html lang="fr" data-brand="turquoise">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#101018">
  <meta name="description" content="${escape(description)}">
  <meta property="og:type" content="${cover ? "article" : "website"}">
  <meta property="og:title" content="${escape(title)}">
  <meta property="og:description" content="${escape(description)}">
  <meta property="og:url" content="${url}">
${cover ? `  <meta property="og:image" content="${escape(new URL(cover, publicUrl).href)}">\n` : ""}  <link rel="canonical" href="${url}">
  <title>${escape(title)} · Urban Culture 242</title>
  <link rel="icon" type="image/svg+xml" href="../assets/brand/242.svg">
  <link rel="stylesheet" href="../assets/brand/signature-mask.css">
  <link rel="stylesheet" href="../assets/styles.css">
  <link rel="stylesheet" href="../assets/editorial.css">
</head>
<body class="story-page">
  <a class="skip-link" href="#contenu">Aller au contenu</a>
  <header class="site-header">
    <a class="brand" href="../" aria-label="Urban Culture 242, accueil">
      <span class="brand-wordmark" aria-hidden="true">Urban Culture</span>
      <span class="brand-signature header-signature" aria-hidden="true"></span>
    </a>
    <a class="header-publications" href="./index.html">Rendez-vous</a>
  </header>
  <main id="contenu" tabindex="-1" class="shell">
${content}
  </main>
  <footer class="story-footer shell">
    <a class="text-link" href="./index.html">Toutes les éditions</a>
    <a class="text-link" href="../#publications">Publications</a>
    <a class="text-link" href="../#contact">Contact</a>
  </footer>
</body>
</html>
`;
}

function card(edition, { assetPrefix = "../", editionPrefix = "./" } = {}) {
  return `<article class="edition-card edition-card--${edition.format}">
  <a href="${editionPrefix + editionFile(edition)}">
    <img src="${escape(relative(edition.cover.path, assetPrefix))}" alt="" loading="lazy" decoding="async">
    <div class="edition-card-copy">
      <p class="eyebrow">${formats[edition.format]}</p>
      <h3>${escape(editionTitle(edition))}</h3>
${edition.format === "month" ? `      <p class="edition-period mono">${escape(edition.period)}</p>
` : ""}      <p>${escape(edition.description)}</p>
    </div>
  </a>
</article>`;
}

function entries(sections, { start = 0, heading = "h2" } = {}) {
  return sections.map((section, index) => {
    const id = "sujet-" + (start + index + 1);
    const date = section.date
      ? ` · <time datetime="${section.date}">${dateFormat.format(new Date(section.date))}</time>` : "";
    const paragraphs = section.paragraphs.map((paragraph) => `        <p>${escape(paragraph)}</p>`).join("\n");
    const links = section.links.map(({ label, url }) => `          <li><a class="text-link" href="${escape(relative(url, "../"))}">${escape(label)}</a></li>`).join("\n");
    return `      <section class="edition-entry" id="${id}" aria-labelledby="${id}-titre">
        <p class="eyebrow">${escape(section.theme)}${date}</p>
        <${heading} id="${id}-titre">${escape(section.title)}</${heading}>
${paragraphs}
        <ul class="edition-links">
${links}
        </ul>
      </section>`;
  }).join("\n");
}

await mkdir(new URL("rendez-vous/", root), { recursive: true });
for (const edition of ordered) {
  const title = editionTitle(edition);
  const isWeek = edition.format === "week";
  const announcements = isWeek ? edition.sections.filter(({ theme }) => theme === "Annonce") : [];
  const subjects = isWeek ? edition.sections.filter(({ theme }) => theme !== "Annonce") : edition.sections;
  const content = `    <article class="story edition-story">
      <header class="story-heading">
${isWeek ? "" : `        <p class="eyebrow">${formats.month}</p>\n`}        <h1>${escape(isWeek ? edition.title : title)}</h1>
        <p class="edition-period mono">${escape(edition.period)}</p>
        <p class="story-description">${escape(edition.description)}</p>
      </header>
      <figure class="story-media edition-cover edition-cover--${edition.format}">
        <img src="${escape(relative(edition.cover.path, "../"))}" alt="${escape(edition.cover.alt)}" fetchpriority="high" decoding="async">
        <figcaption>${escape(edition.cover.credit)}</figcaption>
      </figure>
${isWeek ? "" : `      <nav class="edition-contents" aria-label="Dans cette édition">
${subjects.map(({ theme }, index) => `        <a class="text-link" href="#sujet-${index + 1}">${escape(theme)}</a>`).join("\n")}
      </nav>\n`}      <div class="edition-entries">
${entries(subjects)}
${announcements.length ? `      <section class="edition-announcements" aria-labelledby="annonces-titre">
        <h2 id="annonces-titre">Les annonces de la semaine</h2>
${entries(announcements, { start: subjects.length, heading: "h3" })}
      </section>\n` : ""}      </div>
    </article>`;
  const file = editionFile(edition);
  const pageTitle = isWeek ? `${edition.title} · ${edition.period}` : `${title} · ${edition.period}`;
  await writeFile(new URL(pageUrl(file), root), documentHtml({
    title: pageTitle, description: edition.description, file, cover: edition.cover.path, content,
  }));
}

const archiveDescription = "Retrouvez les sorties de la semaine et le rendez-vous culturel du mois, au Congo et dans la diaspora.";
const archive = `    <section class="story edition-archive" aria-labelledby="archives-titre">
      <header class="story-heading">
        <h1 id="archives-titre">Les rendez-vous</h1>
        <p class="story-description">${archiveDescription}</p>
      </header>
${Object.entries(formats).map(([format, label]) => `      <section class="edition-archive-group" aria-labelledby="archives-${format}">
        <h2 id="archives-${format}">${label}</h2>
        <div class="edition-grid">
${ordered.filter((edition) => edition.format === format).map((edition) => card(edition)).join("\n")}
        </div>
      </section>`).join("\n")}
    </section>`;
await writeFile(new URL(pageUrl("index.html"), root), documentHtml({
  title: archiveName, description: archiveDescription, file: "index.html", content: archive,
}));

const index = new URL("index.html", root);
let source = await readFile(index, "utf8");
const regions = {
  "editions-accueil": [latest.month, latest.week].map((edition) => card(edition, { assetPrefix: "./", editionPrefix: "./rendez-vous/" })).join("\n"),
  "edition-musique": `<a class="text-link" href="./${pageUrl(editionFile(latest.week))}">${formats.week}</a>`,
  "edition-culture": `<a class="text-link" href="./${pageUrl(editionFile(latest.month))}">${formats.month}</a>`,
};
for (const [region, html] of Object.entries(regions)) {
  const start = "<!-- " + region + ":debut -->";
  const end = "<!-- " + region + ":fin -->";
  const first = source.indexOf(start);
  const last = source.indexOf(end, first);
  if (first < 0 || last < 0) throw new Error("Région d’édition introuvable : " + region);
  const indent = source.slice(source.lastIndexOf("\n", first) + 1, first);
  source = source.slice(0, first + start.length)
    + "\n" + html.split("\n").map((line) => indent + line).join("\n")
    + "\n" + indent + source.slice(last);
}
await writeFile(index, source);
console.log(ordered.length + " éditions générées.");
