import { publicUrl } from "./catalogue.mjs";

export function renderArticles({ featured, homeSpotlights = [], author, articles }, source, pages) {
  const bySlug = new Map(articles.map(article => [article.slug, article]));
  const lead = bySlug.get(featured);
  if (!lead) throw new Error("La une doit désigner un sujet publié.");

  const spotlights = homeSpotlights.map(slug => {
    const article = bySlug.get(slug);
    if (!article) throw new Error("Sujet d’accueil introuvable : " + slug);
    return article;
  });
  const homeCards = [...spotlights, ...articles.filter(article => !spotlights.includes(article))]
    .filter(article => article !== lead);

  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  const escapeHtml = value => String(value).replace(/[&<>"]/g, char => entities[char]);
  const asset = (path, prefix = "./") => /^https:\/\//.test(path) ? path : prefix + path;
  const formatDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
  const dateHtml = article => '<time datetime="' + escapeHtml(article.date) + '">' + formatDate.format(new Date(article.date)) + "</time>";
  const articlePath = (article, prefix = "./articles/") => prefix + article.slug + ".html";
  const toVideo = article => {
    const { provider, url } = article.video;
    const attribute = provider === "instagram" ? "data-instagram-video" : "data-publication-video";
    return 'href="' + escapeHtml(url) + '" ' + attribute + '="' + escapeHtml(article.title) + '"';
  };
  const play = '<span class="icon icon-play" aria-hidden="true"></span>';
  const arrow = '<span aria-hidden="true">↗</span>';

  function documentFor(article) {
    const title = escapeHtml(article.title);
    const preview = !article.excerptSeconds && article.video.preview ? ' data-motion-preview="' + escapeHtml(article.video.preview) + '"' : "";
    const excerptEnd = article.excerptSeconds ? ` data-youtube-end="${article.excerptSeconds}"` : "";
    const videoLabel = article.excerptSeconds ? `Voir les ${article.excerptSeconds} premières secondes` : article.video.label;
    const sources = article.sources.map(source => `          <li><a class="text-link" href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.label)} ${arrow}</a></li>`).join("\n");
    const related = article.related?.map(slug => {
      const item = bySlug.get(slug);
      if (!item) throw new Error("Sujet associé introuvable : " + slug);
      return item;
    });
    const relatedLinks = (related ?? articles.filter(item => item !== article).slice(0, 3))
      .map(item => `          <li><a class="text-link" href="${articlePath(item, "./")}">${escapeHtml(item.title)} ${arrow}</a></li>`);
    if (related) relatedLinks.push(`          <li><a class="text-link" href="../#speaks">Tous les entretiens Urban Culture Speaks ${arrow}</a></li>`);
    const alternates = relatedLinks.join("\n");
    const paragraphs = (items, indent) => items.map(paragraph => indent + "<p>" + escapeHtml(paragraph) + "</p>").join("\n");
    const storyCopy = article.chapters ? article.chapters.map(({ title, paragraphs: items }) => `        <section class="story-chapter">
          <h2>${escapeHtml(title)}</h2>
${paragraphs(items, "          ")}
        </section>`).join("\n") : paragraphs(article.paragraphs, "        ");
    const fullVideo = article.excerptSeconds ? `
      <div class="story-watch">
        <a class="text-link" ${toVideo(article)}>Voir l’entretien complet ${arrow}</a>
      </div>` : "";
    return `<!doctype html>
<html lang="fr" data-brand="${escapeHtml(article.brand)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#101018">
  <meta name="description" content="${escapeHtml(article.description)}">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${escapeHtml(article.description)}">
  <meta property="og:image" content="${escapeHtml(new URL(article.cover, publicUrl).href)}">
  <meta property="og:url" content="${new URL(articlePath(article), publicUrl).href}">
  <link rel="canonical" href="${new URL(articlePath(article), publicUrl).href}">
  <title>${title} · Urban Culture 242</title>
  <link rel="icon" type="image/svg+xml" href="../assets/brand/242.svg">
  <link rel="stylesheet" href="../assets/brand/signature-mask.css">
  <link rel="stylesheet" href="../assets/styles.css">
  <link rel="stylesheet" href="../assets/publications.css">
  <link rel="stylesheet" href="../assets/instagram.css">
  <link rel="stylesheet" href="../assets/editorial.css">
  <link rel="stylesheet" href="../assets/motion.css">
  <script src="../assets/vendor/gsap.min.js" defer></script>
  <script src="../assets/vendor/ScrollTrigger.min.js" defer></script>
  <script src="../assets/vendor/SplitText.min.js" defer></script>
  <script src="../assets/motion.js" defer></script>
  <script src="../assets/publications.js" defer></script>
</head>
<body class="story-page">
  <a class="skip-link" href="#contenu">Aller au contenu</a>
  <header class="site-header">
    <a class="brand" href="../#accueil" aria-label="Urban Culture 242, accueil">
      <span class="brand-wordmark" aria-hidden="true">Urban Culture</span>
      <span class="brand-signature header-signature" aria-hidden="true"></span>
    </a>
    <a class="header-publications" href="../#publications">Publications</a>
  </header>
  <main id="contenu" tabindex="-1" class="shell">
    <article class="story">
      <header class="story-heading">
        <p class="eyebrow">${escapeHtml(article.category)} · ${escapeHtml(article.format)}</p>
        <h1 data-motion-title>${title}</h1>
        <p class="story-description">${escapeHtml(article.description)}</p>
        <p class="story-byline"><span>${escapeHtml(author)}</span><span>${escapeHtml(article.dateLabel)} ${dateHtml(article)} · ${escapeHtml(article.place)}</span></p>
      </header>
      <figure class="story-media">
        <a class="story-image" ${toVideo(article)} aria-label="${escapeHtml(videoLabel + " · " + article.title)}"${preview}${excerptEnd}>
          <img src="${escapeHtml(asset(article.cover, "../"))}" alt="${escapeHtml(article.coverAlt)}" fetchpriority="high" decoding="async">
          <span class="story-image-action">${play} ${escapeHtml(videoLabel)}</span>
        </a>
        <figcaption>${escapeHtml(article.credit)}</figcaption>
      </figure>${fullVideo}
      <div class="story-copy">
${storyCopy}
      </div>
      <section class="story-references" aria-labelledby="sources-title">
        <h2 id="sources-title">Sources et crédits</h2>
        <ul>
${sources}
        </ul>
      </section>
      <section class="story-references" aria-labelledby="related-title">
        <h2 id="related-title">À découvrir aussi</h2>
        <ul>
${alternates}
        </ul>
      </section>
    </article>
  </main>
  <footer class="story-footer shell">
    <a class="text-link" href="../#publications">Toutes les publications ${arrow}</a>
    <a class="text-link" href="../#contact">Contacter Urban Culture 242 ${arrow}</a>
  </footer>
  <dialog id="publication-video-panel" class="drawer publication-video-dialog" aria-labelledby="publication-video-title">
    <div class="drawer-header">
      <h2 id="publication-video-title">Vidéo</h2>
      <button class="control close" type="button" data-publication-close aria-label="Fermer la vidéo" autofocus>×</button>
    </div>
    <div class="publication-video-frame"></div>
    <a class="text-link publication-video-source" href="${escapeHtml(article.video.url)}" target="_blank" rel="noopener noreferrer"><span data-video-source-label>Ouvrir la vidéo</span> ${arrow}</a>
  </dialog>
</body>
</html>
`;
  }

  function card(article, { spotlight = false, secondary = false } = {}) {
    const type = spotlight || secondary ? (article.homeLabel ?? article.format) : article.format;
    const variation = spotlight ? " editorial-tile-lead" : secondary ? " editorial-tile-spotlight" : "";
    return `            <li class="editorial-tile${variation}" data-motion-item>
              <a href="${articlePath(article)}">
                <img src="${escapeHtml(asset(article.cover))}" alt="" loading="lazy" decoding="async">
                <span class="mono editorial-tile-type">${escapeHtml(type)}</span>
                <strong>${escapeHtml(article.title)}</strong>${spotlight ? "\n                <p>" + escapeHtml(article.description) + "</p>" : ""}
              </a>
            </li>`;
  }

  for (const article of articles) pages.set("articles/" + article.slug + ".html", documentFor(article));

  // Les relais courts restent consultables à la source si le sujet long est retiré.
  source = source.replace(/data-article="([a-z0-9-]+)" data-original="([^"]+)" href="[^"]*"/g,
    (_, slug, original) => {
      const article = bySlug.get(slug) || articles.find(item => escapeHtml(item.video.url) === original);
      const href = article ? articlePath(article) : original;
      return `data-article="${article?.slug ?? slug}" data-original="${original}" href="${href}"`;
    });

  const regions = {
    partage: `
  <meta property="og:image" content="${escapeHtml(new URL(lead.cover, publicUrl).href)}">
  <meta property="og:description" content="${escapeHtml(lead.description)}">
  `,
    "une-image": `
          <img src="${escapeHtml(asset(lead.cover))}" alt="" fetchpriority="high" decoding="async">
          `,
    "une-sujet": `
              <div class="editorial-hero-story">
                <p class="eyebrow">À la une · ${escapeHtml(lead.format)}</p>
                <h2 data-motion-title>${escapeHtml(lead.title)}</h2>
                <p class="editorial-hero-description">${escapeHtml(lead.description)}</p>
                <p class="editorial-hero-meta mono">${escapeHtml(lead.dateLabel)} ${dateHtml(lead)} · ${escapeHtml(lead.place)}</p>
                <div class="editorial-hero-actions">
                  <a class="button button-primary" href="${articlePath(lead)}">Lire le sujet ${arrow}</a>
                  <a class="instagram-hero-action mono" ${toVideo(lead)}>${play} ${escapeHtml(lead.video.label)}</a>
                </div>
              </div>
              `,
    "sujets-accueil": "\n" + homeCards.map((article, index) => card(article, { spotlight: index === 0, secondary: index === 1 && spotlights.includes(article) })).join("\n") + "\n          ",
    "sujets-publications": "\n" + articles.map(article => card(article)).join("\n") + "\n        ",
  };
  for (const [key, region] of Object.entries(regions)) {
    const start = "<!-- " + key + ":debut -->";
    const end = "<!-- " + key + ":fin -->";
    const first = source.indexOf(start);
    const last = source.indexOf(end, first);
    if (first < 0 || last < 0) throw new Error("Région éditoriale introuvable : " + key);
    source = source.slice(0, first + start.length) + region + source.slice(last);
  }
  return source;
}
