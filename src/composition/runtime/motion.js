// Composición · Se copia junto a index.html: línea de tiempo GSAP de titulares y medios.
const reelTimeline = gsap.timeline({ paused: true });
document.querySelectorAll('.vh-headline, .vh-media:not([data-vh-framing=full-bleed])').forEach(layer => {
  const start = Number(layer.dataset.start);
  const duration = Math.min(0.46, Number(layer.dataset.duration) / 3);
  reelTimeline.fromTo(layer, { y: 22, opacity: 0 }, {
    y: 0, opacity: 1, duration, ease: 'power2.out', immediateRender: false,
  }, start);
});
window.__timelines = window.__timelines || {};
window.__timelines.reel = reelTimeline;
