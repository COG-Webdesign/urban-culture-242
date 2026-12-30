"use strict";

const audio = document.querySelector("#audio");
const catalogueRows = [...document.querySelectorAll("#music-tracks .track")];
const queueRows = catalogueRows.map((row) => row.cloneNode(true));
document.querySelector("[data-queue]").replaceChildren(...queueRows);
const tracks = catalogueRows.map((row, index) => {
  const button = row.querySelector("[data-track]");
  return {
    buttons: [button, queueRows[index].querySelector("[data-track]")],
    id: button.dataset.track,
    title: button.querySelector(".track-title").textContent,
    genre: button.querySelector(".track-genre").textContent,
    cover: button.querySelector(".cover").classList[1],
    source: button.dataset.source,
    duration: Number(button.dataset.duration),
  };
});
const mini = document.querySelector(".mini-player");
const miniToggle = mini.querySelector("[data-mini-toggle]");
const miniName = mini.querySelector(".mini-name");
const playerPanel = document.querySelector("#player-panel");
const menuPanel = document.querySelector("#menu-panel");
const filePreview = location.protocol === "file:";
const toggle = document.querySelector("[data-toggle]");
const mute = document.querySelector("[data-mute]");
const volume = document.querySelector(".volume");
const seek = document.querySelector("#seek");
const elapsed = document.querySelector("#elapsed");
const duration = document.querySelector("#duration");
const playerTitle = document.querySelector("#player-title");
const playerCover = document.querySelector(".player-cover");
const status = document.querySelector(".player-status");
const miniStatus = document.createElement("span");
miniStatus.setAttribute("role", "status");
mini.append(miniStatus);
const trackStatuses = catalogueRows.map(row => {
  const message = document.createElement("p");
  message.className = "track-status";
  message.setAttribute("role", "status");
  row.append(message);
  return message;
});
const spectrum = document.querySelector(".spectrum");
const canvas = spectrum.getContext("2d");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const root = document.documentElement;
const themeColor = document.querySelector('meta[name="theme-color"]');
let spectrumColor = getComputedStyle(root).getPropertyValue("--signal").trim();

let selected = 0;
let hasPlayed = false;
let soundContext;
let analyser;
let frequencies;
let spectrumFrame;

audio.volume = Number(volume.value);

function formatTime(seconds) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function setIcon(button, playing) {
  const icon = button.querySelector(".icon");
  icon.classList.toggle("icon-play", !playing);
  icon.classList.toggle("icon-pause", playing);
}

function updatePlayback() {
  const playing = !audio.paused && !audio.ended;
  const track = tracks[selected];
  playerTitle.textContent = track.title;
  playerCover.className = `cover ${track.cover} player-cover`;
  setIcon(toggle, playing);
  toggle.setAttribute("aria-label", `${playing ? "Mettre en pause" : "Lire"} ${track.title}`);
  hasPlayed ||= playing;
  mini.hidden = !hasPlayed;
  miniName.textContent = track.title;
  miniName.setAttribute("aria-label", `Ouvrir le lecteur · ${track.title}`);
  miniToggle.setAttribute("aria-label", `${playing ? "Mettre en pause" : "Reprendre"} ${track.title}`);
  setIcon(miniToggle, playing);

  for (const [index, entry] of tracks.entries()) {
    const active = index === selected;
    const trackPlaying = active && playing;
    for (const button of entry.buttons) {
      button.toggleAttribute("data-playing", trackPlaying);
      button.querySelector(".track-action").textContent = trackPlaying ? "Mettre en pause" : "Lire";
      setIcon(button, trackPlaying);
    }
  }
}

function updateTime() {
  const end = Number.isFinite(audio.duration) ? audio.duration : tracks[selected].duration;
  seek.max = end;
  seek.value = audio.currentTime;
  elapsed.value = formatTime(audio.currentTime);
  duration.value = formatTime(end);
  seek.setAttribute("aria-valuetext", `${elapsed.value} sur ${duration.value}`);
}

function updateVolume() {
  const quiet = audio.muted || audio.volume === 0;
  mute.setAttribute("aria-pressed", String(quiet));
  mute.setAttribute("aria-label", quiet ? "Rétablir le son" : "Couper le son");
  volume.value = audio.volume;
}

function initAnalyser() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (filePreview || still.matches || !AudioContextClass) return;
  try {
    if (!soundContext) {
      soundContext = new AudioContextClass();
      analyser = soundContext.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;
      frequencies = new Uint8Array(analyser.frequencyBinCount);
      const source = soundContext.createMediaElementSource(audio);
      source.connect(analyser);
      analyser.connect(soundContext.destination);
    }
    if (soundContext.state === "suspended") soundContext.resume().catch(() => {});
  } catch {
    analyser = undefined;
  }
}

function drawSpectrum(active) {
  if (active && analyser) analyser.getByteFrequencyData(frequencies);
  const fallback = active && filePreview
    ? (localAudioLevels[tracks[selected].id]?.[Math.floor(audio.currentTime * 20)] || 0) / 100
    : 0;
  const level = active && analyser ? (frequencies[1] + frequencies[2] + frequencies[3]) / 765 : fallback;

  if (canvas && playerPanel.open) {
    const bars = 14;
    const width = spectrum.width / bars;
    const center = spectrum.height / 2;
    canvas.clearRect(0, 0, spectrum.width, spectrum.height);
    canvas.fillStyle = spectrumColor;
    for (let index = 0; index < bars; index++) {
      const energy = active && analyser ? frequencies[2 + index * 2] / 255 : fallback * (1 - index / bars);
      const height = 4 + energy * (spectrum.height - 8);
      canvas.fillRect(index * width, center - height / 2, width - 5, height);
    }
  }
  root.style.setProperty("--level", level.toFixed(2));
}

function refreshSpectrum() {
  cancelAnimationFrame(spectrumFrame);
  const active = Boolean((analyser || filePreview) && !audio.paused && !audio.ended && !audio.muted && audio.volume > 0 && !still.matches && !document.hidden);
  drawSpectrum(active);
  if (active) spectrumFrame = requestAnimationFrame(refreshSpectrum);
}

function playbackError(message) {
  status.textContent = message;
  miniStatus.textContent = message ? "Lecture impossible" : "";
  trackStatuses.forEach((element, index) => {
    element.textContent = index === selected ? message : "";
  });
}

function play() {
  playbackError("");
  const index = selected;
  if (audio.error) audio.load();
  initAnalyser();
  audio.play().catch((error) => {
    if (index === selected && error.name !== "AbortError") playbackError("Lecture impossible. Appuyez à nouveau sur lecture pour réessayer.");
  });
}

function selectTrack(index, playNow) {
  if (index !== selected) {
    selected = index;
    audio.src = tracks[index].source;
    updatePlayback();
    updateTime();
  }
  if (playNow) play();
}

function togglePlayback() {
  if (audio.error || audio.paused || audio.ended) play();
  else audio.pause();
}

tracks.forEach((track, index) => {
  for (const button of track.buttons) {
    button.addEventListener("click", () => {
      if (selected === index) togglePlayback();
      else selectTrack(index, true);
    });
  }
});

const catalogueFilter = document.querySelector("[data-catalogue-filter]");
const catalogueCount = document.querySelector("[data-catalogue-count]");
for (const genre of new Set(tracks.map((track) => track.genre))) {
  catalogueFilter.add(new Option(genre, genre));
}

function filterCatalogue() {
  const style = catalogueFilter.value;
  let count = 0;
  catalogueRows.forEach((row, index) => {
    const matches = !style || tracks[index].genre === style;
    row.hidden = !matches;
    if (matches) count += 1;
  });
  catalogueCount.textContent = count === 1 ? "1 démo instrumentale" : `${count} démos instrumentales`;
}

catalogueFilter.addEventListener("change", filterCatalogue);
filterCatalogue();

miniToggle.addEventListener("click", togglePlayback);
toggle.addEventListener("click", togglePlayback);
document.querySelector("[data-previous]").addEventListener("click", () => {
  if (audio.currentTime > 3) audio.currentTime = 0;
  else selectTrack((selected + tracks.length - 1) % tracks.length, true);
});
document.querySelector("[data-next]").addEventListener("click", () => {
  selectTrack((selected + 1) % tracks.length, true);
});
mute.addEventListener("click", () => {
  if (audio.volume === 0) {
    audio.volume = 0.85;
    audio.muted = false;
  } else {
    audio.muted = !audio.muted;
  }
});
volume.addEventListener("input", () => {
  audio.volume = Number(volume.value);
  audio.muted = false;
});
seek.addEventListener("input", () => {
  audio.currentTime = Number(seek.value);
  updateTime();
});

for (const event of ["play", "pause", "ended"]) {
  audio.addEventListener(event, () => {
    updatePlayback();
    refreshSpectrum();
  });
}
for (const event of ["timeupdate", "durationchange", "loadedmetadata", "emptied", "seeking"]) {
  audio.addEventListener(event, updateTime);
}
audio.addEventListener("volumechange", () => {
  updateVolume();
  refreshSpectrum();
});
audio.addEventListener("ended", () => {
  if (selected + 1 < tracks.length) selectTrack(selected + 1, true);
});
audio.addEventListener("error", () => {
  playbackError("Extrait indisponible. Appuyez à nouveau sur lecture pour réessayer.");
  updatePlayback();
  refreshSpectrum();
});
document.addEventListener("visibilitychange", refreshSpectrum);
still.addEventListener("change", refreshSpectrum);
updatePlayback();
updateVolume();
drawSpectrum(false);

const panels = [
  [menuPanel, [...document.querySelectorAll("[data-open-menu]")]],
  [playerPanel, [...document.querySelectorAll("[data-open-player]")]],
];

function openPanel(panel) {
  if (panel.open) return;
  panel.showModal();
  if (panel === playerPanel) {
    updatePlayback();
    refreshSpectrum();
  }
  for (const [dialog, triggers] of panels) {
    if (dialog === panel) triggers.forEach((trigger) => trigger.setAttribute("aria-expanded", "true"));
  }
}

for (const [panel, triggers] of panels) {
  triggers.forEach((trigger) => trigger.addEventListener("click", () => openPanel(panel)));
  panel.querySelector("[data-close]").addEventListener("click", () => panel.close());
  panel.addEventListener("close", () => {
    triggers.forEach((trigger) => trigger.setAttribute("aria-expanded", "false"));
    if (panel === playerPanel) updatePlayback();
  });
  panel.addEventListener("click", (event) => {
    if (event.target !== panel) return;
    const rect = panel.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
      panel.close();
    }
  });
}

const hero = document.querySelector(".hero");
const navLinks = [...menuPanel.querySelectorAll(".site-nav a")];
const views = [...document.querySelectorAll("[data-view]")];
const anchors = {
  "rendez-vous": "accueil",
  "a-lire": "accueil",
  projet: "accueil",
  selection: "accueil",
  galerie: "accueil",
  sorties: "musique",
  catalogue: "musique",
  dates: "scene",
  portraits: "publications",
  instagram: "publications",
  speaks: "publications",
  lives: "publications",
  stories: "publications",
};
const gallery = document.querySelector("#galerie");
const galleryWindow = gallery.querySelector(".gallery-window");
const galleryTrack = gallery.querySelector(".gallery-track");
const pinnedSequences = [...document.querySelectorAll("[data-scroll-sequence]")].map((section) => ({
  view: section.closest("[data-view]"),
  section,
  panel: section.querySelector(".scroll-pin"),
  progress: null,
}));
const pinnedMotion = matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 480px)");
let activeView;
let scrollFrame = 0;

function applyBrand(brand) {
  if (root.dataset.brand === brand) return;
  root.dataset.brand = brand;
  const palette = getComputedStyle(root);
  spectrumColor = palette.getPropertyValue("--signal").trim();
  themeColor.content = palette.getPropertyValue("--ink").trim();
  refreshSpectrum();
}

function measureGallery() {
  if (!pinnedMotion.matches || activeView !== views[0]) return;
  const travel = Math.max(0, galleryTrack.scrollWidth - galleryWindow.clientWidth);
  gallery.style.setProperty("--gallery-travel", `${travel}px`);
  gallery.style.setProperty("--scroll-runway", `${Math.round(travel * 1.12)}px`);
}

// Convert the focused card's horizontal position to the same vertical
// scroll range used by the sticky gallery, in either tab direction.
galleryTrack.addEventListener("focusin", event => {
  if (!pinnedMotion.matches || !event.target.matches("a:focus-visible")) return;
  const card = event.target.getBoundingClientRect();
  const track = galleryTrack.getBoundingClientRect();
  const width = galleryWindow.clientWidth;
  const travel = galleryTrack.scrollWidth - width;
  if (travel <= 0) return;
  const distance = gallery.offsetHeight - gallery.querySelector(".scroll-pin").offsetHeight;
  const center = card.left - track.left + (card.width - width) / 2;
  const phase = Math.max(0, Math.min(1, center / travel));
  const top = window.scrollY + gallery.getBoundingClientRect().top;
  window.scrollTo({ top: top + distance * (.045 + phase / 1.1), behavior: "instant" });
  scheduleScroll();
});

function findView(hash) {
  return views.find((view) => view.dataset.view === (anchors[hash] || hash)) || views[0];
}

function renderView(focusHeading) {
  const hash = location.hash.slice(1);
  if (hash === "contenu" && activeView) return;
  const next = findView(hash);
  const anchor = Object.hasOwn(anchors, hash) ? document.getElementById(hash) : null;
  const changed = activeView !== next;
  menuPanel.close();

  if (changed) {
    window.urbanMotion?.unmount();
    for (const view of views) {
      view.hidden = view !== next;
      view.classList.remove("view-enter");
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    if (activeView && !window.urbanMotion) next.classList.add("view-enter");
    activeView = next;
    applyBrand(next.dataset.brand);
    measureGallery();
    const name = next.querySelector("h1").innerText.trim().replace(/\s+/g, " ");
    document.title = next === views[0] ? "Urban Culture 242" : `${name} · Urban Culture 242`;
  }

  const navHash = hash === "galerie" ? "#galerie" : `#${next.dataset.view}`;
  document.querySelector(".footer-return").hash = next.dataset.view;
  for (const link of navLinks) {
    if (link.hash === navHash) link.setAttribute("aria-current", hash === "galerie" ? "location" : "page");
    else link.removeAttribute("aria-current");
  }

  if (anchor) anchor.scrollIntoView({ behavior: still.matches || changed ? "instant" : "smooth" });
  if (focusHeading) (anchor || next).querySelector("h1, h2").focus({ preventScroll: true });
  if (!anchor && focusHeading && !changed) window.scrollTo({ top: 0, behavior: "instant" });
  if (changed) window.urbanMotion?.mount(next);
  scheduleScroll();
}

function showView(focusHeading = false) {
  const hash = location.hash.slice(1);
  if (hash === "contenu" && activeView) return;
  const motion = window.urbanMotion;
  if (activeView && motion && (motion.isNavigating() || findView(hash) !== activeView)) {
    menuPanel.close();
    motion.animateNavigation(() => renderView(focusHeading));
    return;
  }
  renderView(focusHeading);
}

function updateScroll() {
  scrollFrame = 0;

  const onHome = activeView === views[0];
  const offset = onHome && !still.matches ? Math.min(window.scrollY, hero.offsetHeight) * 0.15 : 0;
  const brandScope = onHome && gallery.getBoundingClientRect().top <= 120 ? gallery : activeView;
  const visibleSequences = pinnedMotion.matches ? pinnedSequences.filter(({ view }) => view === activeView) : [];
  const progressByPanel = visibleSequences.map(({ section, panel }) => {
    const bounds = section.getBoundingClientRect();
    const distance = bounds.height - panel.offsetHeight;
    return distance > 0 ? Math.max(0, Math.min(1, -bounds.top / distance)).toFixed(4) : "0";
  });

  applyBrand(brandScope.dataset.brand);
  if (onHome) hero.style.setProperty("--scroll-offset", `${offset}px`);
  progressByPanel.forEach((progress, index) => {
    const sequence = visibleSequences[index];
    if (sequence.progress === progress) return;
    sequence.panel.style.setProperty("--scroll-progress", progress);
    sequence.progress = progress;
  });
}

function scheduleScroll() {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(updateScroll);
}

function resizeScroll() {
  measureGallery();
  scheduleScroll();
}

for (const link of document.querySelectorAll('a[href^="#"]')) {
  link.addEventListener("click", (event) => {
    if (event.button || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    if (link.hash === "#contenu") {
      activeView.querySelector("h1").focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    showView(true);
  });
}

window.addEventListener("hashchange", () => showView());
window.addEventListener("scroll", scheduleScroll, { passive: true });
window.addEventListener("resize", resizeScroll);
pinnedMotion.addEventListener("change", resizeScroll);
still.addEventListener("change", scheduleScroll);
root.classList.add("scroll-sequences-ready");
showView();

if ("IntersectionObserver" in window) {
  root.classList.add("motion-ready");
  const reveal = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("visible");
      reveal.unobserve(entry.target);
    }
  }, { threshold: 0.12 });
  document.querySelectorAll("[data-reveal]").forEach((element) => reveal.observe(element));
}

const contactDraft = document.querySelector("#contact-draft");
const contactMessage = contactDraft.elements.namedItem("message");
const contactStatus = document.querySelector(".contact-status");
const contactFallback = document.querySelector(".contact-copy-fallback");
const contactFallbackText = contactFallback.querySelector("textarea");

contactDraft.addEventListener("submit", (event) => event.preventDefault());
contactDraft.addEventListener("input", () => {
  contactMessage.setCustomValidity("");
  contactStatus.textContent = "";
  contactFallback.hidden = true;
});
contactDraft.querySelector("[data-contact-copy]").addEventListener("click", async () => {
  const message = contactMessage.value.trim();
  contactMessage.setCustomValidity(message ? "" : "Saisissez votre message.");
  if (!contactDraft.reportValidity()) return;

  const fields = new FormData(contactDraft);
  const signature = [fields.get("sender").trim(), fields.get("email").trim()].filter(Boolean).join("\n");
  const draft = [`Objet : ${fields.get("topic")}`, message, signature].filter(Boolean).join("\n\n");

  try {
    await navigator.clipboard.writeText(draft);
    contactFallback.hidden = true;
    contactStatus.textContent = "Message copié.";
  } catch {
    contactFallback.hidden = false;
    contactFallbackText.value = draft;
    contactStatus.textContent = "Copiez le texte sélectionné.";
    contactFallbackText.focus();
    contactFallbackText.select();
  }
});
