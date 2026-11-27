(() => {
  const grid = document.querySelector('[data-membership-grid]');
  if (!grid) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let opening;

  function reset() {
    const previous = opening;
    opening = null;
    if (!previous) return;
    previous.card.classList.remove('is-unfolding');
    for (const animation of previous.animations) animation.cancel();
  }
  window.addEventListener('pagehide', reset);
  window.addEventListener('pageshow', reset);

  grid.addEventListener('click', async event => {
    const card = event.target.closest('a.member-club-card[href]');
    if (!card || event.defaultPrevented || event.button !== 0 || event.metaKey ||
        event.ctrlKey || event.shiftKey || event.altKey || card.hasAttribute('download') ||
        (card.target && card.target !== '_self')) return;
    if (opening) { event.preventDefault(); return; }
    const front = card.querySelector('.folder-flap');
    const paper = card.querySelector('.jacket-pages');
    if (reduced.matches || !front?.animate || !paper) return;

    event.preventDefault();
    const state = { card, animations: [] };
    opening = state;
    card.classList.add('is-unfolding');
    const destination = card.href;
    try {
      const fold = front.animate([
        { transform: 'perspective(850px) rotateX(0deg)' },
        { transform: 'perspective(850px) rotateX(-65deg)' }
      ], { duration: 400, easing: 'cubic-bezier(.32,.03,.2,1)', fill: 'forwards' });
      state.animations.push(fold);
      const lift = paper.animate([
        { transform: 'translateY(0) rotate(1.6deg)' },
        { transform: 'translateY(-13px) rotate(-1.4deg)' }
      ], { duration: 287, delay: 47, easing: 'ease-out', fill: 'forwards' });
      state.animations.push(lift);
      await fold.finished;
    } catch {
      // The link still works if the browser interrupts the animation.
    }
    if (opening === state) {
      location.assign(destination);
    }
  });
})();