(() => {
  const lab = document.querySelector('.academy-lab');
  if (!lab) return;

  const list = lab.querySelector('.lab-tabs');
  const buttons = Array.from(list.querySelectorAll('button'));
  const panels = buttons.map(button => document.getElementById(button.getAttribute('aria-controls')));
  if (!buttons.length || panels.some(panel => !panel || !lab.contains(panel))) return;

  const select = (index, focus = false) => {
    buttons.forEach((button, i) => {
      button.setAttribute('aria-selected', String(i === index));
      button.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
    if (focus) buttons[index].focus();
  };

  list.setAttribute('role', 'tablist');
  buttons.forEach((button, index) => {
    button.setAttribute('role', 'tab');
    panels[index].setAttribute('role', 'tabpanel');
    panels[index].setAttribute('aria-labelledby', button.id);
    panels[index].tabIndex = 0;
    button.addEventListener('click', () => select(index));
    button.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const n = buttons.length;
      const next = {
        ArrowRight: (index + 1) % n,
        ArrowLeft: (index + n - 1) % n,
        Home: 0,
        End: n - 1
      }[event.key];
      if (typeof next !== 'number') return;
      event.preventDefault();
      select(next, true);
    });
  });
  select(0);
  list.hidden = false;
  lab.querySelector('.lab-instruction').hidden = false;
})();

(() => {
  const panel = document.getElementById('lab-panel-xg');
  const sim = panel?.querySelector('.shot-sim');
  if (!sim) return;
  const points = Array.from(sim.querySelectorAll('[data-shot]'));
  const scores = Array.from(sim.querySelectorAll('[data-shot-reading]'));
  const routes = Array.from(sim.querySelectorAll('[data-shot-route]'));
  if (!points.length || points.length !== scores.length || points.length !== routes.length) return;
  const choose = shot => {
    points.forEach(point => point.setAttribute('aria-pressed', String(point.dataset.shot === shot)));
    scores.forEach(score => { score.hidden = score.dataset.shotReading !== shot; });
    routes.forEach(route => route.classList.toggle('shot-route-active', route.dataset.shotRoute === shot));
  };
  points.forEach(point => point.addEventListener('click', () => choose(point.dataset.shot)));
  choose(points[0].dataset.shot);
  panel.querySelector('.shot-fallback').hidden = true;
  sim.hidden = false;
})();
