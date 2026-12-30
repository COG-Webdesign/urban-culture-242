"use strict";

{
  const profile = "https://www.instagram.com";
  const feedUrl = new URL("./instagram/feed.json", document.currentScript.src);
  const latest = document.querySelector("[data-instagram-latest]");
  const latestList = latest.querySelector("ul");
  const feedStatus = document.querySelector(".instagram-feed-status");
  const fallbackImage = new URL("./brand/multicolore.svg", document.currentScript.src).href;
  const snapshot = document.querySelector("#instagram-snapshot");
  let lastFeed = "";
  let latestDate = "";
  let refreshing = false;

  function isPost(post) {
    if (!post || !/^[\w-]+$/.test(post.id) || !["p", "reel"].includes(post.kind) ||
      typeof post.title !== "string" || !post.title.trim() || !Number.isFinite(Date.parse(post.date)) ||
      !Number.isFinite(post.width) || !Number.isFinite(post.height) ||
      post.width <= 0 || post.height <= 0 || typeof post.url !== "string") return false;
    return post.url.startsWith(profile + "/") && post.url.endsWith("/" + post.kind + "/" + post.id + "/");
  }

  function mediaRoles(posts) {
    const wide = posts.filter(post => post.width / post.height >= 1.23);
    const portraits = posts.filter(post => post.height >= post.width);
    const photos = posts.filter(post => post.photo);
    const reels = posts.filter(post => post.kind === "reel");
    const hero = wide.find(post => post.photo) || wide.find(post => post.people) || wide[0] || photos[0] || posts[0];
    const stage = wide.find(post => post !== hero) || posts[1];
    const project = photos[0] || portraits.find(post => post.people) || portraits[0] || posts[2];
    const roles = {
      hero, stage, project,
      music: wide.find(post => post !== hero && post !== stage) || reels[0] || posts[3],
    };

    const gallery = new Set();
    [photos, wide, portraits, wide, posts].forEach((pool, index) => {
      const post = [...pool, ...posts].find(item => !gallery.has(item.id));
      gallery.add(post.id);
      roles["gallery-" + (index + 1)] = post;
    });
    reels.slice(0, 3).forEach((post, index) => {
      roles["reel-" + (index + 1)] = post;
    });
    return roles;
  }

  function applyFeed(posts) {
    const roles = mediaRoles(posts);
    for (const link of document.querySelectorAll(".instagram-reel-link")) {
      link.closest("li").hidden = !roles[link.dataset.instagramLink];
    }
    for (const element of document.querySelectorAll("[data-instagram-image], [data-instagram-background]")) {
      const post = roles[element.dataset.instagramImage || element.dataset.instagramBackground];
      if (!post) continue;
      const src = new URL(post.id + ".webp", feedUrl).href;
      if (element instanceof HTMLImageElement) {
        element.onerror = () => {
          element.onerror = null;
          element.src = fallbackImage;
          element.alt = "Visuel indisponible · " + post.title;
        };
        element.alt = element.hasAttribute("data-instagram-alt") ? "Publication Instagram · " + post.title : "";
        if (element.src !== src) element.src = src;
        else if (element.complete && !element.naturalWidth) element.onerror();
      } else {
        const poster = new Image();
        element.dataset.poster = src;
        poster.onload = () => {
          if (element.dataset.poster === src) element.style.setProperty("--instagram-image", 'url("' + src + '")');
        };
        poster.onerror = () => {
          if (element.dataset.poster === src) element.style.removeProperty("--instagram-image");
        };
        poster.src = src;
      }
    }

    for (const link of document.querySelectorAll("[data-instagram-link]")) {
      const post = roles[link.dataset.instagramLink];
      if (!post) continue;
      const video = post.kind === "reel";
      const action = video ? "Voir le Reel" : "Voir la publication";
      link.href = post.url;
      link.setAttribute("aria-label", action + " · " + post.title);
      if (video) link.dataset.instagramVideo = post.title;
      else delete link.dataset.instagramVideo;
      const label = link.querySelector("[data-instagram-label]");
      if (label) label.textContent = action;
    }

    for (const caption of document.querySelectorAll("[data-instagram-caption]")) {
      const post = roles[caption.dataset.instagramCaption];
      if (post) caption.textContent = post.title;
    }

    const featuredReels = new Set([roles["reel-1"], roles["reel-2"], roles["reel-3"]]);
    const otherPosts = posts.filter(post => !featuredReels.has(post));
    latestList.replaceChildren(...otherPosts.map(post => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.className = "text-link";
      link.href = post.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = post.title;
      if (post.kind === "reel") link.dataset.instagramVideo = post.title;
      item.append(link);
      return item;
    }));
    latest.hidden = otherPosts.length === 0;
  }

  function display(raw) {
    if (raw === lastFeed) return;
    const entries = JSON.parse(raw);
    if (!Array.isArray(entries)) throw new Error("Flux invalide");
    const posts = [...new Map(entries.filter(isPost).map(post => [post.id, post])).values()];
    if (posts.length < 5) throw new Error("Flux incomplet");
    applyFeed(posts);
    latestDate = new Date(posts[0].date).toLocaleDateString("fr-FR", {
      dateStyle: "long", timeZone: "Africa/Brazzaville",
    });
    lastFeed = raw;
  }

  function describeFeed(offline) {
    const date = latestDate ? "Dernière publication du " + latestDate : "Sélection d’archives";
    feedStatus.textContent = offline ? "Actualisation indisponible · " + date : date;
  }

  async function refreshFeed() {
    if (refreshing) return;
    refreshing = true;
    try {
      const response = await fetch(feedUrl, { cache: "no-cache", signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error("Flux indisponible");
      display(await response.text());
      describeFeed(false);
    } catch {
      describeFeed(true);
    } finally {
      refreshing = false;
    }
  }

  try {
    display(snapshot.textContent);
    describeFeed(false);
  } catch {
    describeFeed(true);
  }
  if (location.protocol !== "file:") {
    refreshFeed();
    const refreshVisible = () => { if (!document.hidden) refreshFeed(); };
    window.setInterval(refreshVisible, 5 * 60_000);
    document.addEventListener("visibilitychange", refreshVisible);
  }
}
