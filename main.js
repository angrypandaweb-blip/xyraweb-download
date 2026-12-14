// Point the big button at the right download for this visitor's computer.
(function () {
  const ua = navigator.userAgent;
  let os = null, label = null;
  if (/Android/i.test(ua)) { os = 'android'; label = 'Download for Android'; }
  else if (/Windows/i.test(ua)) { os = 'win'; label = 'Download for Windows'; }
  else if (/Macintosh|Mac OS X/i.test(ua)) { os = 'mac'; label = 'Download for Mac'; }
  else if (/Linux/i.test(ua) && !/Android/i.test(ua)) { os = 'linux'; label = 'Download for Linux'; }
  if (/iPhone|iPad/i.test(ua)) {
    document.getElementById('osNote').textContent = 'XyraWeb is on computers and Android for now. iPhone is coming later.';
    return;
  }
  const card = os && document.querySelector('.card[data-os="' + os + '"]');
  if (!card) return;
  card.classList.add('mine');
  const btn = document.getElementById('mainBtn');
  btn.textContent = label;
  btn.href = card.href;
})();
