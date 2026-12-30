const escape = text => text.replace(/[&<>"]/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;",
})[c]);

export function validateFeed(posts) {
  if (!Array.isArray(posts) || posts.length < 5 || posts.length > 12 ||
      new Set(posts.map(post => post.id)).size !== posts.length) throw new Error("Flux Instagram incomplet ou en double.");
  for (const post of posts) {
    if (typeof post.id !== "string" || !/^[\w-]+$/.test(post.id) || !["reel", "p"].includes(post.kind) ||
        typeof post.title !== "string" || !post.title.trim() || !Number.isFinite(Date.parse(post.date)) ||
        !Number.isSafeInteger(post.width) || post.width < 1 || !Number.isSafeInteger(post.height) || post.height < 1 ||
        post.url !== "https://www.instagram.com/urban_culture_242/" + post.kind + "/" + post.id + "/") {
      throw new Error("Publication Instagram invalide : " + post.id);
    }
  }
}

function card(post, index) {
  const role = "reel-" + (index + 1);
  // Keep the remaining slots available for a later refresh, including a feed with no Reels.
  const title = post ? escape(post.title) : "";
  const href = post ? post.url : "https://www.instagram.com/urban_culture_242/";
  const image = post ? './assets/instagram/' + post.id + '.webp' : "./assets/brand/multicolore.svg";
  return `          <li${post ? "" : " hidden"}>
            <a class="instagram-reel-link" href="${href}" target="_blank" rel="noopener noreferrer" aria-label="Voir le Reel · ${title}" data-instagram-link="${role}" data-instagram-video="${title}">
              <img src="${image}" alt="" loading="lazy" decoding="async" data-instagram-image="${role}">
              <span class="instagram-reel-title"><span class="icon icon-play" aria-hidden="true"></span> <span data-instagram-caption="${role}">${title}</span></span>
            </a>
          </li>`;
}

export function renderInstagram(source, posts) {
  const snapshot = JSON.stringify(posts).replaceAll("<", "\\u003c");
  const reels = posts.filter(p => p.kind === "reel").slice(0, 3);
  const links = posts.filter(p => !reels.includes(p)).map(post => {
    const title = escape(post.title);
    const video = post.kind === "reel" ? ' data-instagram-video="' + title + '"' : "";
    return `            <li><a class="text-link" href="${post.url}" target="_blank" rel="noopener noreferrer"${video}>${title}</a></li>`;
  });
  const date = new Date(posts[0].date).toLocaleDateString("fr-FR", { dateStyle: "long", timeZone: "Africa/Brazzaville" });
  const regions = {
    flux: '\n  <script type="application/json" id="instagram-snapshot">' + snapshot + '</script>\n  ',
    "publications-instagram": `
        <p class="instagram-feed-status" role="status">Dernière publication du ${date}</p>
        <ul class="instagram-reels">
${Array.from({ length: 3 }, (_, i) => card(reels[i], i)).join("\n")}
        </ul>
        <details class="editorial-links instagram-latest" data-instagram-latest>
          <summary>Autres publications récentes</summary>
          <ul class="editorial-link-grid">
${links.join("\n")}
          </ul>
        </details>
        `,
  };
  for (const [region, html] of Object.entries(regions)) {
    const start = "<!-- " + region + ":debut -->";
    const end = "<!-- " + region + ":fin -->";
    const first = source.indexOf(start);
    const last = source.indexOf(end, first);
    if (first < 0 || last < 0) throw new Error("Emplacement du flux manquant : " + region);
    source = source.slice(0, first + start.length) + html + source.slice(last);
  }
  return source;
}
