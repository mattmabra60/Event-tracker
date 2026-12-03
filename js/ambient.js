// Drive the ambient background with pointer and scroll movement.
export function initAmbientBackground() {
  const root = document.documentElement;

  document.addEventListener('pointermove', event => {
    const x = `${(event.clientX / window.innerWidth) * 100}%`;
    const y = `${(event.clientY / window.innerHeight) * 100}%`;
    root.style.setProperty('--pointer-x', x);
    root.style.setProperty('--pointer-y', y);
  }, { passive: true });

  window.addEventListener('scroll', () => {
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const progress = maxScroll > 0 ? window.scrollY / maxScroll : 0;
    root.style.setProperty('--scroll-progress', progress.toFixed(3));
  }, { passive: true });
}
