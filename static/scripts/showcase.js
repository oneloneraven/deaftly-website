const video = document.getElementById("showcase-video");
const toggle = document.getElementById("showcase-toggle");

if (video instanceof HTMLVideoElement && toggle) {
  // The browser can refuse to play, as iPhones do in Low Power Mode; the button then still says Play.
  const play = () => video.play().catch(() => {});
  const label = () => {
    if (video.ended) toggle.textContent = "Play again";
    else toggle.textContent = video.paused ? "Play video" : "Pause video";
  };
  for (const event of ["play", "pause", "ended", "emptied"]) video.addEventListener(event, label);
  toggle.addEventListener("click", () => (video.paused ? play() : video.pause()));

  // A browser picks a video's source once, so the one for the new width has to be loaded.
  window.matchMedia("(min-width: 48rem)").addEventListener("change", () => {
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
      ([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        play();
      },
      { threshold: 0.5 },
    );
    seen.observe(video);
    toggle.addEventListener("click", () => seen.disconnect(), { once: true });
  }
}
