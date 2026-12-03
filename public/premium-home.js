(() => {
  const root = document.body;
  if (!root.classList.contains('premium-home')) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const button = document.querySelector('.motion-control');
  let paused = reduced.matches;
  try { paused = paused || localStorage.getItem('bazarsport-motion') === 'paused'; } catch {}
  const update = () => {
    root.classList.toggle('motion-paused', paused);
    button.setAttribute('aria-pressed', String(paused));
    const english = document.documentElement.lang === 'en';
    button.textContent = paused ? (english ? 'Resume motion' : 'Пусни движението') : (english ? 'Pause motion' : 'Спри движението');
  };
  if (button) {
    button.hidden = false;
    update();
    button.addEventListener('click', () => {
      paused = !paused;
      try { localStorage.setItem('bazarsport-motion', paused ? 'paused' : 'playing'); } catch {}
      update();
    });
    new MutationObserver(update).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    reduced.addEventListener('change', () => { paused = reduced.matches; update(); });
  }
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        if (!paused && !reduced.matches) entry.target.classList.add('reveal-enter');
        observer.unobserve(entry.target);
      });
    }, { threshold: .12 });
    document.querySelectorAll('.section-heading,.features>a,.academy-lesson,.editorial-banner').forEach(el => observer.observe(el));
  }
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.querySelectorAll('.features>a').forEach(card => {
      card.addEventListener('pointermove', event => {
        if (paused || reduced.matches) return;
        const box = card.getBoundingClientRect();
        card.style.setProperty('--light-x', `${((event.clientX - box.left) / box.width) * 100}%`);
        card.style.setProperty('--light-y', `${((event.clientY - box.top) / box.height) * 100}%`);
      });
    });
  }
  document.addEventListener('visibilitychange', () => {
    root.classList.toggle('motion-paused', document.hidden || paused);
  });
})();
