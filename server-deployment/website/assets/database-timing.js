(() => {
  if (document.getElementById('database-timing')) return;
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('css/database-timing.css?v=20261210-1', document.currentScript.src).href;
  document.head.append(stylesheet);

  const panel = document.createElement('details');
  panel.id = 'database-timing';
  try {
    panel.open = sessionStorage.getItem('club-database-timing-open') !== 'false';
  } catch {
    panel.open = true;
  }
  panel.addEventListener('toggle', () => {
    try {
      sessionStorage.setItem('club-database-timing-open', String(panel.open));
    } catch {}
  });
  const summary = document.createElement('summary');
  const heading = document.createElement('span');
  heading.className = 'timing-heading';
  heading.textContent = 'Database time';
  const total = document.createElement('span');
  total.className = 'timing-total';
  total.textContent = '— ms';
  summary.append(heading, total);
  const waiting = document.createElement('div');
  waiting.className = 'timing-waiting';
  waiting.textContent = 'Run a search to view SQL execution time.';
  const history = document.createElement('div');
  history.className = 'timing-history';
  const scope = document.createElement('p');
  scope.className = 'timing-scope';
  scope.textContent = 'SQL execution per operation · milliseconds';
  panel.append(summary, waiting, history, scope);
  document.body.append(panel);

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const response = await originalFetch(...args);
    const requestUrl = new URL(args[0] instanceof Request ? args[0].url : String(args[0]), location.href);
    const endpoint = requestUrl.pathname.split('/').pop();
    const action = requestUrl.searchParams.get('action');
    const background = (endpoint === 'auth.php' && action === 'me') ||
      (endpoint === 'workflows.php' && (action === 'inbox' || action === 'list'));
    if (background) return response;
    const header = response.headers.get('X-Database-Timing');
    if (!header) return response;
    let timings;
    try { timings = JSON.parse(header); } catch { return response; }
    waiting.remove();
    const url = new URL(args[0] instanceof Request ? args[0].url : String(args[0]), location.href);
    const row = document.createElement('div');
    row.className = 'timing-request';
    const requestHead = document.createElement('div');
    requestHead.className = 'timing-request-head';
    const method = document.createElement('span');
    method.className = 'timing-method';
    method.textContent = args[1]?.method || (args[0] instanceof Request ? args[0].method : 'GET');
    const name = document.createElement('span');
    name.className = 'timing-request-name';
    name.textContent = `${url.pathname.split('/').pop()} · ${url.searchParams.get('action') || 'request'}`;
    const status = document.createElement('span');
    status.className = 'timing-status';
    status.textContent = String(response.status);
    requestHead.append(method, name, status);
    const metrics = document.createElement('div');
    metrics.className = 'timing-metrics';
    let elapsed = 0;
    for (const [operation, value] of Object.entries(timings)) {
      elapsed += value.ms;
      const metric = document.createElement('span');
      metric.className = 'timing-metric';
      const label = document.createElement('span');
      label.className = 'timing-metric-label';
      label.textContent = `${operation} ×${value.count}`;
      metric.append(label, document.createTextNode(`${value.ms.toFixed(3)} ms`));
      metrics.append(metric);
    }
    total.textContent = `${elapsed.toFixed(3)} ms`;
    row.append(requestHead, metrics);
    history.prepend(row);
    while (history.children.length > 4) history.lastElementChild.remove();
    return response;
  };
})();
