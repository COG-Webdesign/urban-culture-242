"use strict";

if (location.protocol !== "file:") {
  const dialog = document.querySelector("#publication-video-panel");
  const videoFrame = dialog.querySelector(".publication-video-frame");
  const title = dialog.querySelector("h2");
  const source = dialog.querySelector(".publication-video-source");
  const sourceLabel = source.querySelector("[data-video-source-label]");

  const selector = "a[data-publication-video], a[data-instagram-video]";
  function openVideo(link, event) {
    const url = new URL(link.href);
    const instagram = url.origin === "https://www.instagram.com";
    const videoTitle = instagram ? link.dataset.instagramVideo : link.dataset.publicationVideo;
    let embed;
    if (instagram) {
      const post = url.pathname.match(/^\/(?:[\w.]+\/)?(reel|p)\/([\w-]+)\/?$/);
      if (post) embed = new URL("/" + post[1] + "/" + post[2] + "/embed/", url.origin).href;
    } else if (url.origin === "https://www.youtube.com") {
      const id = url.searchParams.get("v");
      if (/^[\w-]{11}$/.test(id || "")) {
        const player = new URL("/embed/" + id, "https://www.youtube-nocookie.com");
        player.search = "autoplay=1&playsinline=1";
        if (/^[1-9]\d*$/.test(link.dataset.youtubeEnd || "")) {
          player.searchParams.set("end", link.dataset.youtubeEnd);
        }
        embed = player.href;
      }
    }
    if (!embed || !videoTitle) return;
    if (event) {
      event.preventDefault();
      history.pushState({ video: link.href, end: link.dataset.youtubeEnd }, "", location.href);
    }

    const frame = document.createElement("iframe");
    frame.src = embed;
    frame.title = videoTitle;
    frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen = true;

    dialog.classList.toggle("instagram-player", instagram);
    title.textContent = videoTitle;
    source.href = link.href;
    sourceLabel.textContent = instagram ? "Ouvrir sur Instagram" : "Ouvrir sur YouTube";
    videoFrame.replaceChildren(frame);
    document.querySelector("#audio")?.pause();
    dialog.showModal();
    dialog.scrollTo(0, 0);
  }

  document.addEventListener("click", event => {
    const link = event.target.closest(selector);
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    openVideo(link, event);
  });

  window.addEventListener("popstate", ({ state }) => {
    if (!state?.video) {
      dialog.close();
      return;
    }
    const link = [...document.querySelectorAll(selector)].find(item =>
      item.href === state.video && item.dataset.youtubeEnd === state.end);
    if (link && !dialog.open) openVideo(link);
  });
  dialog.querySelector("[data-publication-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    videoFrame.replaceChildren();
    if (history.state?.video) history.back();
  });
}
