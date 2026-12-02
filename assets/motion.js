"use strict";

(() => {
  const { gsap, ScrollTrigger, SplitText } = window;
  if (!gsap || !ScrollTrigger || !SplitText) return;
  gsap.registerPlugin(ScrollTrigger, SplitText);
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  const curtain = document.createElement("div");
  const mark = document.createElement("span");

  curtain.className = "edition-curtain";
  curtain.hidden = true;
  curtain.setAttribute("aria-hidden", "true");
  mark.className = "brand-signature";
  curtain.append(mark);
  document.body.append(curtain);
  root.classList.add("editorial-motion-ready");

  let transition;
  let pendingNavigation;
  let viewMotion;

  function animateNavigation(commit) {
    if (reduced.matches || document.hidden) {
      commit();
      return;
    }

    pendingNavigation = commit;
    if (transition) return;

    curtain.hidden = false;
    gsap.set(curtain, { clipPath: "inset(0 100% 0 0)" });
    gsap.set(mark, { scale: .91, opacity: .25 });
    transition = gsap.timeline({
      onComplete() {
        curtain.hidden = true;
        transition = null;
        if (pendingNavigation) animateNavigation(pendingNavigation);
      },
    });
    transition
      .to(curtain, { clipPath: "inset(0 0% 0 0)", duration: .23, ease: "power3.inOut" })
      .to(mark, { scale: 1, opacity: 1, duration: .21, ease: "power2.out" }, 0)
      .call(() => {
        const current = pendingNavigation;
        pendingNavigation = null;
        current?.();
      })
      .to(curtain, { clipPath: "inset(0 0 0 100%)", duration: .31, ease: "power3.inOut" });
  }

  function finishNavigation() {
    if (!transition) return;
    transition.kill();
    transition = null;
    curtain.hidden = true;
    const current = pendingNavigation;
    pendingNavigation = null;
    current?.();
  }

  function unmount() {
    viewMotion?.revert();
    viewMotion = null;
  }

  function mount(view) {
    unmount();
    viewMotion = gsap.matchMedia();
    viewMotion.add({
      motion: "(prefers-reduced-motion: no-preference)",
      wide: "(min-width: 800px) and (min-height: 600px)",
    }, ({ conditions }) => {
      if (!conditions.motion) return;
      const splitTitles = [];
      for (const title of view.querySelectorAll("[data-motion-title], .view-hero h1, .publications-intro h1, .contact-intro h1")) {
        const heroTitle = Boolean(title.closest(".hero, .view-hero, .story-heading"));
        splitTitles.push(SplitText.create(title, {
          type: "lines",
          mask: "lines",
          autoSplit: true,
          onSplit(split) {
            return gsap.from(split.lines, {
              yPercent: 108,
              duration: .68,
              stagger: .09,
              ease: "power3.out",
              ...(heroTitle ? { delay: .08 } : { scrollTrigger: { trigger: title, start: "top 91%", once: true } }),
            });
          },
        }));
      }

      const heroLogo = view.querySelector(".hero-logo");
      if (heroLogo) {
        gsap.fromTo(view.querySelector(".hero-image img"), {
          clipPath: "polygon(0 73%, 100% 39%, 100% 100%, 0 100%)", scale: 1.04,
        }, {
          clipPath: "polygon(0 0%, 100% 0%, 100% 100%, 0 100%)", scale: 1,
          duration: .75, ease: "power3.out",
        });
        gsap.from(heroLogo, { clipPath: "inset(100% 0 0 0)", y: 22, duration: .76, ease: "power3.out" });
        gsap.from(view.querySelector(".editorial-hero-meta"), { y: 10, opacity: 0, duration: .42, delay: .13 });
      }

      for (const group of view.querySelectorAll("[data-motion-stagger]")) {
        const items = group.querySelectorAll("[data-motion-item]");
        gsap.from(items, {
          y: 30, opacity: 0, duration: .55, stagger: .07, ease: "power2.out",
          scrollTrigger: { trigger: group, start: "top 89%", once: true },
        });
      }

      const narrative = view.querySelector("[data-motion-narrative]");
      if (narrative && conditions.wide) {
        const visual = narrative.querySelector("[data-motion-pin]");
        ScrollTrigger.create({
          trigger: narrative, start: "top top+=115",
          end: () => "+=" + Math.max(1, narrative.offsetHeight - visual.offsetHeight),
          pin: visual, pinSpacing: false, invalidateOnRefresh: true,
        });
        gsap.from(narrative.querySelectorAll("[data-motion-step]"), {
          x: 27, opacity: .05, duration: .55, stagger: .12,
          scrollTrigger: { trigger: narrative, start: "top 77%", once: true },
        });
      }

      const footer = document.querySelector("[data-motion-footer]");
      if (footer && conditions.wide) {
        gsap.fromTo(footer.querySelector(".footer-media"), { yPercent: -8 }, {
          yPercent: 5, ease: "none",
          scrollTrigger: { trigger: footer, start: "top bottom", end: "bottom bottom", scrub: true, invalidateOnRefresh: true },
        });
      }

      return () => splitTitles.forEach(split => split.revert());
    });
  }

  for (const drawer of document.querySelectorAll(".menu-drawer, #player-panel")) {
    drawer.querySelectorAll(".site-nav > a, .menu-outbound, .queue .track").forEach((item, index) => {
      item.style.setProperty("--reveal-order", Math.min(index, 11));
    });
  }

  const follower = document.createElement("img");
  follower.className = "edition-cover-follower";
  follower.alt = "";
  follower.hidden = true;
  follower.setAttribute("aria-hidden", "true");
  document.body.append(follower);
  for (const item of document.querySelectorAll("[data-motion-cover]")) {
    item.addEventListener("pointermove", event => {
      if (!fine.matches || reduced.matches || event.pointerType !== "mouse") return;
      const url = item.dataset.motionCover;
      if (follower.getAttribute("src") !== url) follower.src = url;
      follower.hidden = false;
      const left = event.clientX + 194 < innerWidth ? event.clientX + 17 : event.clientX - 194;
      const top = Math.max(10, Math.min(innerHeight - 120, event.clientY + 16));
      follower.style.transform = "translate3d(" + left + "px," + top + "px,0)";
    });
    item.addEventListener("pointerleave", () => { follower.hidden = true; });
  }

  let stopPreview;
  for (const link of document.querySelectorAll("[data-motion-preview]")) {
    const id = link.dataset.motionPreview;
    if (!/^[\w-]{11}$/.test(id)) continue;
    let preview;
    let timer;
    const remove = () => {
      clearTimeout(timer);
      preview?.remove();
      preview = null;
    };
    link.addEventListener("pointerenter", event => {
      if (!fine.matches || reduced.matches || event.pointerType !== "mouse" ||
        document.hidden || document.querySelector("dialog[open]")) return;
      stopPreview?.();
      stopPreview = remove;
      timer = setTimeout(() => {
        preview = document.createElement("iframe");
        preview.className = "edition-video-preview";
        preview.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&mute=1&controls=0&playsinline=1&loop=1&playlist=" + id;
        preview.title = "Aperçu silencieux";
        preview.tabIndex = -1;
        preview.setAttribute("aria-hidden", "true");
        preview.allow = "autoplay; encrypted-media";
        link.append(preview);
      }, 420);
    });
    link.addEventListener("pointerleave", remove);
    link.addEventListener("click", remove);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopPreview?.();
      finishNavigation();
    }
  });
  reduced.addEventListener("change", () => {
    if (reduced.matches) {
      stopPreview?.();
      follower.hidden = true;
      finishNavigation();
    }
  });
  window.urbanMotion = { animateNavigation, unmount, mount, isNavigating: () => Boolean(transition) };
  const story = document.querySelector(".story-page main");
  if (story) mount(story);
})();
