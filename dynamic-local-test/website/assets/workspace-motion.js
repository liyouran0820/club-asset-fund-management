/* ============================================================================
   社团工作台动效层
   ----------------------------------------------------------------------------
   配合 css/workspace-flat.css 使用，只作用于 club.php 的 #club-records。
   club-forms.js 每次重绘后，这里通过 MutationObserver 重新打标记，
   因此不需要在业务代码里插桩。
   ========================================================================== */
(() => {
  /* ------------------------------------------------------- 导航栏聚光灯 */
  // 只写入坐标，渐变和裁切全部交给 CSS；离开时移除变量回到默认位置。
  for (const bar of document.querySelectorAll('.page > header.navbar')) {
    let bounds = null;
    const track = event => {
      if (event.pointerType === 'touch' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      bounds ??= bar.getBoundingClientRect();
      bar.style.setProperty('--ws-glow-x', `${event.clientX - bounds.left}px`);
      bar.style.setProperty('--ws-glow-y', `${event.clientY - bounds.top}px`);
    };
    // 每次进入重新量一次：页面滚动或缩放后旧坐标就失效了。
    bar.addEventListener('pointerenter', () => { bounds = null; });
    bar.addEventListener('pointermove', track);
    bar.addEventListener('pointerleave', () => { bounds = null; });
  }

  const page = document.querySelector('main[data-page]');
  const region = document.querySelector('#club-records');
  if (!page || !region) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  /* ----------------------------------------------------------- 数字递增 */

  function countUp(node) {
    if (reduce.matches || node.dataset.wsCounted === '1') return;
    const raw = node.textContent.trim();
    const parts = raw.match(/^(¥\s*)?(-?[\d,]+(?:\.\d+)?)(.*)$/);
    if (!parts) return;
    const prefix = parts[1] || '';
    const value = Number(parts[2].replace(/,/g, ''));
    const suffix = parts[3] || '';
    if (!Number.isFinite(value) || Math.abs(value) < 2) return;

    node.dataset.wsCounted = '1';
    const decimals = (parts[2].split('.')[1] || '').length;
    const started = performance.now();
    const tick = now => {
      const progress = Math.min(1, (now - started) / 700);
      const eased = 1 - Math.pow(1 - progress, 3);
      node.textContent = prefix + (value * eased).toFixed(decimals) + suffix;
      if (progress < 1) requestAnimationFrame(tick);
      else node.textContent = raw;
    };
    node.textContent = prefix + (0).toFixed(decimals) + suffix;
    requestAnimationFrame(tick);
  }

  /* --------------------------------------------------------------- 标记 */

  function annotate() {
    let blocks = 0;
    for (const card of region.querySelectorAll('.card')) {
      if (card.dataset.wsShown !== '1' && !card.parentElement?.closest('.card')) {
        card.dataset.wsShown = '1';
        card.style.setProperty('--ws-i', String(Math.min(blocks++, 8)));
        if (!reduce.matches) card.classList.add('ws-reveal');
      }
    }

    for (const node of region.querySelectorAll('.card-sm .h2, .card > .h1')) countUp(node);

    let rows = 0;
    for (const row of region.querySelectorAll('tbody > tr')) {
      if (row.dataset.wsShown === '1') continue;
      row.dataset.wsShown = '1';
      row.style.setProperty('--ws-i', String(Math.min(rows++, 12)));
      if (!reduce.matches) row.classList.add('ws-reveal-row');
    }
  }

  /* --------------------------------------------- 跟随重绘自动重新标注 */

  let scheduled = 0;
  new MutationObserver(() => {
    if (scheduled) return;
    scheduled = requestAnimationFrame(() => {
      scheduled = 0;
      annotate();
    });
  }).observe(region, { childList: true, subtree: true });

  reduce.addEventListener('change', () => {
    if (!reduce.matches) return;
    for (const node of region.querySelectorAll('.ws-reveal, .ws-reveal-row')) {
      node.classList.remove('ws-reveal', 'ws-reveal-row');
    }
  });

  annotate();
})();
