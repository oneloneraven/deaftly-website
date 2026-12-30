const video = document.getElementById("showcase-video");
const toggle = document.getElementById("showcase-toggle");
// The profile and level both videos are encoded with.
const FORMAT = 'video/mp4; codecs="avc1.64001F"';

if (video instanceof HTMLVideoElement && !video.canPlayType(FORMAT)) {
  // Firefox on Linux may have no H.264 decoder. The still behind the video stays, with the description in view.
  video.hidden = true;
  document.getElementById("showcase-description")?.classList.remove("visually-hidden");
} else if (video instanceof HTMLVideoElement && toggle) {
  // The browser can refuse to play, as iPhones do in Low Power Mode; the button then still offers Play.
  const play = () => video.play().catch(() => {});
  const LABELS = { playing: "Pause video", paused: "Play video", ended: "Play again" };
  const label = () => {
    const state = video.ended ? "ended" : video.paused ? "paused" : "playing";
    toggle.dataset.state = state;
    toggle.setAttribute("aria-label", LABELS[state]);
  };
  for (const event of ["play", "pause", "ended", "emptied"]) video.addEventListener(event, label);
  toggle.addEventListener("click", () => (video.paused ? play() : video.pause()));

  // The pause button covers the middle of the video, so it goes once the mouse rests. A tap needs no button.
  let resting = 0;
  const wake = (/** @type {Event} */ event) => {
    if (event instanceof PointerEvent && event.pointerType === "touch") return;
    if (event.type === "focus" && !toggle.matches(":focus-visible")) return;
    toggle.classList.add("is-awake");
    clearTimeout(resting);
    resting = window.setTimeout(() => toggle.classList.remove("is-awake"), 2000);
  };
  for (const event of ["pointermove", "focus", "click"]) toggle.addEventListener(event, wake);

  // A browser picks a video's source once, so the one for the new width has to be loaded.
  window.matchMedia("(min-width: 30rem)").addEventListener("change", () => {
    const { currentTime, ended, paused } = video;
    video.load();
    if (ended) return;
    video.currentTime = currentTime;
    if (!paused) play();
  });

  video.controls = false;
  toggle.hidden = false;

  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const seen = new IntersectionObserver(
      entries => {
        const { boundingClientRect, intersectionRect, rootBounds } = entries[entries.length - 1];
        // A phone on its side is shorter than the video, so there it has to fill the screen instead.
        const most = Math.min(boundingClientRect.height, rootBounds?.height ?? Infinity);
        if (intersectionRect.height < 0.98 * most) return;
        seen.disconnect();
        play();
      },
      { threshold: Array.from({ length: 101 }, (_, i) => i / 100) },
    );
    seen.observe(video);
    toggle.addEventListener("click", () => seen.disconnect(), { once: true });
  }
}
