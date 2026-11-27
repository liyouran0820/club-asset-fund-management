(() => {
  const surfaces = [
    ['#665c99','#e2dcf2'], ['#39736c','#d6eee5'], ['#486d97','#dceafa'],
    ['#805d82','#f0deed'], ['#405c70','#d6e8ed'], ['#59736c','#dfebdb']
  ];
  const node = (tag, cls, value) => {
    const e = document.createElement(tag);
    e.className = cls;
    if (value != null) e.textContent = value;
    return e;
  };
  window.clubFolderCover = function(club, role) {
    const id = String(club.club_id);
    const number = Number(id.match(/\d+$/)?.[0]) || 0;
    const cover = node('div', 'file-jacket motif-' + (number % 3));
    cover.dataset.club = id;
    const [ink, wash] = surfaces[number % surfaces.length];
    cover.style.setProperty('--cover-ink', ink);
    cover.style.setProperty('--cover-wash', wash);
    const meta = node('div','jacket-meta');
    meta.append(node('span','jacket-type',role || club.category || 'Club'),node('span','jacket-id',id));
    const title = node('h2','jacket-title',club.club_name);
    title.dataset.i18nIgnore = '';
    if ([...club.club_name].length > 12) title.classList.add('long-title');
    const art = node('div','jacket-art');
    art.setAttribute('aria-hidden','true');
    art.append(node('i','field-lines'));
    for (const part of ['back','pages','face']) {
      const plane=node('i','jacket-'+part);
      plane.setAttribute('aria-hidden','true');
      cover.append(plane);
    }
    const emblem = document.getElementById('mark-' + id);
    if (emblem) cover.append(emblem.content.cloneNode(true));
    cover.append(meta,title,art);
    return cover;
  };
})();