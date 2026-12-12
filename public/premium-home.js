(() => {
  const root = document.body;
  if (!root.classList.contains('premium-home')) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const button = document.querySelector('.motion-control');
  let paused = reduced.matches;
  try { const choice = localStorage.getItem('bazarsport-motion'); if (choice) paused = choice === 'paused'; } catch {}
  const update = () => {
    root.classList.toggle('motion-paused', paused);
    root.classList.toggle('motion-opt-in', !paused);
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
        if (!paused) entry.target.classList.add('reveal-enter');
        observer.unobserve(entry.target);
      });
    }, { threshold: .12 });
    document.querySelectorAll('.section-heading,.features>a,.academy-lesson,.editorial-banner').forEach(el => observer.observe(el));
  }
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.querySelectorAll('.features>a').forEach(card => {
      card.addEventListener('pointermove', event => {
        if (paused) return;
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

(() => {
  const root = document.body;
  const track = document.querySelector('.cinema-track');
  const stage = document.querySelector('.cinema-stage');
  if (!track || !stage) return;
  const scenes = [...stage.querySelectorAll('[data-scene]')];
  const steps = [...stage.querySelectorAll('[data-step]')];
  let active = 0, pending = false;
  root.classList.add('cinema-ready');
  stage.querySelector('.cinema-navigation').hidden = false;
  const translate = () => {
    const lang = document.documentElement.lang === 'en' ? 'en' : 'bg';
    stage.querySelectorAll('[data-bg]').forEach(el => { el.textContent = el.dataset[lang]; });
  };
  const select = index => {
    active = index;
    stage.dataset.active = String(index);
    scenes.forEach((scene, i) => { scene.hidden = i !== index; });
    steps.forEach((step, i) => {
      if (i === index) step.setAttribute('aria-current', 'step');
      else step.removeAttribute('aria-current');
    });
  };
  const render = () => {
    pending = false;
    if (root.classList.contains('motion-paused')) return;
    const distance = Math.max(1, track.offsetHeight - stage.offsetHeight);
    const progress = Math.max(0, Math.min(1, -track.getBoundingClientRect().top / distance));
    stage.style.setProperty('--scene-progress', String(progress));
    const next = Math.min(2, Math.floor(progress * 3));
    // Do not hide a currently keyboard-focused link while the visitor uses it.
    if (next !== active && !scenes[active].contains(document.activeElement)) select(next);
  };
  const schedule = () => { if (!pending) { pending = true; requestAnimationFrame(render); } };
  steps.forEach((step, i) => step.addEventListener('click', () => {
    select(i);
    stage.style.setProperty('--scene-progress', String(i / 2));
    if (!root.classList.contains('motion-paused')) {
      const top = window.scrollY + track.getBoundingClientRect().top;
      window.scrollTo({top: top + Math.max(0, track.offsetHeight - stage.offsetHeight) * [0, .5, 1][i], behavior:'instant'});
    }
  }));
  window.addEventListener('scroll', schedule, {passive:true});
  window.addEventListener('resize', schedule, {passive:true});
  new MutationObserver(() => { translate(); }).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:['class']});
  select(0); translate(); render();
})();
