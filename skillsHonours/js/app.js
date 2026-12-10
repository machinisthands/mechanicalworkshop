/* Images: retry a failed load up to 3 times (slow or patchy mobile data) */
(function(){function retry(t){var n=+(t.getAttribute('data-retry')||0);if(n>=3)return;t.setAttribute('data-retry',n+1);var s=(t.currentSrc||t.src||'').replace(/[?&]r=\d+$/,'');if(!s)return;setTimeout(function(){t.removeAttribute('srcset');var p=t.parentNode;if(p&&p.tagName==='PICTURE')[].slice.call(p.querySelectorAll('source')).forEach(function(x){p.removeChild(x)});t.src=s+(s.indexOf('?')<0?'?':'&')+'r='+(n+1)},700*(n+1))}document.addEventListener('error',function(e){if(e.target&&e.target.tagName==='IMG')retry(e.target)},true);function sweep(){[].forEach.call(document.images,function(i){if(i.complete&&!i.naturalWidth&&(i.currentSrc||i.getAttribute('src'))&&!i.getAttribute('data-retry'))retry(i)})}sweep();if(document.readyState!=='complete')window.addEventListener('load',sweep)})();
/*! IndiaSkills Achievers – TKMCE Mechanical: photo guard + year filter */

{
  // Show the page only when it is not inside another site's frame (clickjacking guard).
  if (window.top !== window.self) {
    document.documentElement.hidden = true;
    try { window.top.location.replace(window.location.href); } catch (_) {}
  }

  // All images: no save menu on right-click / long-press, no drag-out.
  const guard = (ev) => { if (ev.target.closest('img, picture, .frame, .who, .card')) ev.preventDefault(); };
  document.addEventListener('contextmenu', guard);
  document.addEventListener('dragstart', (ev) => { if (ev.target.tagName === 'IMG') ev.preventDefault(); });

  // Year filter for the achiever cards.
  const filters = document.querySelector('.filters');
  const cards = [...document.querySelectorAll('.card')];
  filters.addEventListener('click', (ev) => {
    const btn = ev.target.closest('button');
    if (!btn) return;
    const year = btn.dataset.y;
    for (const b of filters.children) b.setAttribute('aria-pressed', b === btn);
    for (const c of cards) c.hidden = year !== 'All' && !c.dataset.y.split(' ').includes(year);
  });
}
