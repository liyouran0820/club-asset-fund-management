(() => {
  const folders = [...document.querySelectorAll('.archive-scene .folder')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let areas, pointer, frame;
  let active = null;

  function measure() {
    areas = folders.map(folder => {
      const box = folder.getBoundingClientRect();
      const rotation = new DOMMatrixReadOnly(getComputedStyle(folder).transform);
      return { folder, cx: box.left + box.width / 2, cy: box.top + box.height / 2,
        halfWidth: folder.offsetWidth / 2, halfHeight: folder.offsetHeight / 2,
        cos: rotation.a, sin: rotation.b };
    });
  }

  function update() {
    frame = 0;
    let next = null, strength = 0;
    if (pointer && !reduced.matches) {
      const reach = Math.min(86, Math.max(42, innerWidth * 0.06));
      let best = Infinity;
      for (const area of areas) {
        const dx = pointer.x - area.cx, dy = pointer.y - area.cy;
        const x = dx * area.cos + dy * area.sin;
        const y = -dx * area.sin + dy * area.cos;
        // The loose front cover extends a little below the resting back board.
        const fraction = (x + area.halfWidth) / (2 * area.halfWidth);
        const overhang = fraction >= 0 && fraction <= 0.67
          ? fraction * area.halfWidth * 0.9 : 0;
        const outsideX = Math.max(0, Math.abs(x) - area.halfWidth);
        const outsideY = Math.max(0, -area.halfHeight - y, y - area.halfHeight - overhang);
        const distance = Math.hypot(outsideX, outsideY);
        // In an overlap, later folders are painted in front.
        if (distance < reach && distance <= best) {
          next = area.folder;
          best = distance;
          const t = 1 - distance / reach;
          strength = t * t * (3 - 2 * t);
        }
      }
    }
    if (active && active !== next) active.style.removeProperty('--proximity');
    if (next) next.style.setProperty('--proximity', strength.toFixed(3));
    active = next;
  }

  function queue() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function release() {
    pointer = null;
    update();
  }
  function track(event) {
    if (!event.isPrimary || reduced.matches) return;
    pointer = event.target.closest?.('.card, [data-club-brand], .container > .text-secondary')
      ? null : { x: event.clientX, y: event.clientY };
    queue();
  }
  measure();
  window.addEventListener('resize', () => { measure(); release(); });
  window.addEventListener('pointermove', track, { passive: true });
  window.addEventListener('pointerdown', track, { passive: true });
  window.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') release(); });
  document.documentElement.addEventListener('pointerleave', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', release);
  reduced.addEventListener('change', release);
})();
