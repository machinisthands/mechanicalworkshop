if(window.top!==window.self){try{if(window.top.location.origin!==location.origin)throw 0}catch(e){window.top.location.replace(location.href)}}
/*! IndiaSkills Achievers – TKMCE Mechanical: photo guard + year filter */

{
  // Show the page only when it is not inside another site's frame (clickjacking guard).
  if (window.top !== window.self) {
    document.documentElement.hidden = true;
    try { window.top.location.replace(window.location.href); } catch (_) {}
  }

  // Students' photos: no save menu on right-click / long-press.
  const guard = (ev) => { if (ev.target.closest('.frame, .who, .card')) ev.preventDefault(); };
  document.addEventListener('contextmenu', guard);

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
