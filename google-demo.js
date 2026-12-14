// Xyra search box on top, Google's Programmable Search results widget underneath.
(function () {
  const params = new URLSearchParams(location.search);
  if (params.get('cx')) localStorage.setItem('xyraCx', params.get('cx').trim());
  let cx = localStorage.getItem('xyraCx');
  const $ = (id) => document.getElementById(id);
  let ready = false, pending = params.get('q') || '';
  if (pending) $('q').value = pending;

  $('cxf').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('cx').value.trim();
    if (!/^[\w:-]{8,}$/.test(v)) { $('cx').focus(); return; }
    localStorage.setItem('xyraCx', v); location.reload();
  });
  $('reset').addEventListener('click', (e) => { e.preventDefault(); localStorage.removeItem('xyraCx'); location.href = location.pathname; });

  $('qf').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('q').value.trim(); if (!q) return;
    history.replaceState(null, '', '?q=' + encodeURIComponent(q));
    if (!cx) { $('setup').hidden = false; $('cx').focus(); return; }
    run(q);
  });

  function run(q) {
    $('hint').hidden = true;
    if (!ready) { pending = q; return; }
    google.search.cse.element.getElement('xyra').execute(q);
  }

  if (!cx) { $('setup').hidden = false; return; }
  $('hint').hidden = !!pending;
  window.__gcse = {
    parsetags: 'explicit',
    callback: function () {
      google.search.cse.element.render({ div: 'res', tag: 'searchresults-only', gname: 'xyra', attributes: { linkTarget: '_self' } });
      ready = true;
      if (pending) run(pending);
    }
  };
  const s = document.createElement('script');
  s.async = true; s.src = 'https://cse.google.com/cse.js?cx=' + encodeURIComponent(cx);
  s.onerror = () => { $('res').innerHTML = '<p class="hint">Google search could not load. Check the search engine ID or your connection.</p>'; };
  document.head.append(s);
})();
