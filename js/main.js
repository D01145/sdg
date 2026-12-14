/* Somali Development Group: scroll story, interactions and forms. */
{
  const root = document.documentElement;
  const reduce = root.classList.contains('rm');
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const mobile = () => innerWidth <= 860;

  /* Optional: set to your form endpoint (Formspree, Basin, your own API...).
     While empty, forms validate and show a preview note without sending anything. */
  const FORM_ENDPOINT = '';

  $('#yr').textContent = new Date().getFullYear();
  const Field = window.SDGField;
  const hasGsap = !!window.gsap && !!window.ScrollTrigger;

  /* ---------- field view per section ---------- */
  const viewOf = el => (el.dataset[mobile() ? 'viewM' : 'view'] || el.dataset.view || '1,0,0,1').split(',').map(Number);
  let activeEl = null;
  function applyView(el, instant) {
    if (!Field || !el) return;
    activeEl = el;
    Field.setShape(el.dataset.shape);
    const [scale, x, y, alpha] = viewOf(el);
    const warm = el.dataset.shape === 'sun';
    root.style.setProperty('--dawn-o', warm ? .9 : .35);
    root.style.setProperty('--dawn', warm ? '#2F78C4' : '#174B80');
    if (hasGsap && !instant && !reduce) gsap.to(Field.view, { scale, x, y, alpha, duration: 1.8, ease: 'expo.out', overwrite: true });
    else Object.assign(Field.view, { scale, x, y, alpha });
  }
  addEventListener('resize', () => activeEl && applyView(activeEl, true));

  /* ---------- tabs ---------- */
  const tabs = $$('[role=tab]');
  const select = (tab, focus) => {
    tabs.forEach(t => {
      const on = t === tab;
      t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1;
      $('#' + t.getAttribute('aria-controls')).hidden = !on;
    });
    if (focus) tab.focus();
    if (hasGsap && !reduce) gsap.fromTo('#' + tab.getAttribute('aria-controls'), { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: .9, ease: 'expo.out' });
    if (hasGsap) ScrollTrigger.refresh();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(t));
    t.addEventListener('keydown', e => {
      const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (k) { e.preventDefault(); select(tabs[(i + k + tabs.length) % tabs.length], true); }
    });
  });
  $$('[data-path]').forEach(a => a.addEventListener('click', () => select($('#t-' + a.dataset.path))));

  /* ---------- forms ---------- */
  const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  $$('.form').forEach(form => {
    const status = $('.status', form);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      let bad = null;
      $$('[required]', form).forEach(f => {
        const ok = f.type === 'checkbox' ? f.checked : f.type === 'email' ? emailOk(f.value.trim()) : f.value.trim() !== '';
        f.setAttribute('aria-invalid', !ok);
        if (!ok && !bad) bad = f;
      });
      if (bad) {
        status.className = 'status err';
        status.textContent = bad.type === 'checkbox' ? 'Please tick the confirmation box.' : bad.type === 'email' ? 'Please enter a valid email address.' : 'Please complete the highlighted fields.';
        bad.focus(); return;
      }
      const fd = new FormData(form);
      const data = Object.fromEntries([...new Set(fd.keys())].map(k => [k, fd.getAll(k).join(', ')]));
      data.path = form.dataset.kind;
      const btn = $('button[type=submit]', form); btn.disabled = true;
      try {
        if (!FORM_ENDPOINT) {
          status.className = 'status ok';
          status.textContent = 'Preview mode: your details were checked but not sent. Connect a form endpoint in js/main.js before launch.';
        } else {
          const res = await fetch(FORM_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
          if (!res.ok) throw new Error(res.status);
          form.reset(); status.className = 'status ok';
          status.textContent = 'Thank you. You are on the list, and we will be in touch.';
        }
      } catch { status.className = 'status err'; status.textContent = 'Sorry, that did not go through. Please try again in a moment.'; }
      finally { btn.disabled = false; }
    });
    form.addEventListener('input', e => { if (e.target.getAttribute('aria-invalid') === 'true') e.target.setAttribute('aria-invalid', 'false'); });
  });

  /* ---------- mobile menu ---------- */
  const burger = $('.burger'), menu = $('#menu'), navEl = $('.nav');
  let onMenu = () => {};
  const setMenu = o => {
    menu.classList.toggle('open', o); navEl.classList.toggle('menu-open', o);
    burger.setAttribute('aria-expanded', o); burger.setAttribute('aria-label', o ? 'Close menu' : 'Open menu');
    document.body.style.overflow = o ? 'hidden' : '';
    onMenu(o);
  };
  const closeMenu = () => menu.classList.contains('open') && setMenu(false);
  burger.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
  addEventListener('resize', () => innerWidth > 980 && closeMenu());
  menu.addEventListener('click', e => { if (e.target.closest('a')) closeMenu(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });

  /* ---------- org chart connectors, measured from the real boxes ---------- */
  const org = $('.org'), orgSvg = $('.org-svg'), coopTag = $('.coop-tag');
  function drawOrg() {
    if (getComputedStyle(orgSvg).display === 'none') return;
    const o = org.getBoundingClientRect();
    const r = s => { const b = $(s, org).getBoundingClientRect(); return { l: b.left - o.left, t: b.top - o.top, r: b.right - o.left, b: b.bottom - o.top, cx: (b.left + b.right) / 2 - o.left, cy: (b.top + b.bottom) / 2 - o.top }; };
    const h = r('.n-hold'), f = r('.n-found'), s = ['.n-s1', '.n-s2', '.n-s3'].map(r), sp = r('.n-spv');
    const bus = (h.b + s[0].t) / 2, bus2 = (s[0].b + sp.t) / 2;
    const tree = `M${h.cx} ${h.b}V${bus}M${s[0].cx} ${bus}H${s[2].cx}${s.map(n => `M${n.cx} ${bus}V${n.t}`).join('')}${s.map(n => `M${n.cx} ${n.b}V${bus2}`).join('')}M${s[0].cx} ${bus2}H${s[2].cx}M${s[1].cx} ${bus2}V${sp.t}`;
    const coop = `M${h.r} ${h.cy}H${f.l}`;
    orgSvg.setAttribute('viewBox', `0 0 ${o.width} ${o.height}`);
    orgSvg.innerHTML = `<path class="base" d="${tree}"/><path class="pulse" d="${tree}"/><path class="coop" d="${coop}"/>`;
    coopTag.style.left = (h.r + f.l) / 2 + 'px'; coopTag.style.top = h.cy + 'px';
  }
  const orgObserver = new ResizeObserver(drawOrg); orgObserver.observe(org);

  /* ---------- tilt + magnetic + cursor ---------- */
  if (fine && !reduce) {
    $$('.tilt').forEach(el => {
      el.addEventListener('pointermove', e => {
        const b = el.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
        el.style.setProperty('--mx', x * 100 + '%'); el.style.setProperty('--my', y * 100 + '%');
        el.style.transform = `perspective(900px) rotateX(${(0.5 - y) * 6}deg) rotateY(${(x - 0.5) * 8}deg)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
    $$('.mag').forEach(el => {
      const span = $('span', el);
      el.addEventListener('pointermove', e => {
        const b = el.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2;
        el.style.transform = `translate(${x * .25}px,${y * .35}px)`; if (span) span.style.transform = `translate(${x * .12}px,${y * .15}px)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; if (span) span.style.transform = ''; });
    });
    const cur = $('.cursor'), dot = $('i', cur), ring = $('b', cur);
    let mx = innerWidth / 2, my = innerHeight / 2, rx = mx, ry = my;
    addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; dot.style.transform = `translate(${mx}px,${my}px) translate(-50%,-50%)`; }, { passive: true });
    addEventListener('pointerdown', () => cur.classList.add('down')); addEventListener('pointerup', () => cur.classList.remove('down'));
    document.addEventListener('pointerover', e => cur.classList.toggle('hover', !!e.target.closest('a,button,summary,label,.tilt')));
    (function loop() { rx += (mx - rx) * .16; ry += (my - ry) * .16; ring.style.transform = `translate(${rx}px,${ry}px) translate(-50%,-50%)`; requestAnimationFrame(loop); })();
  }

  /* ---------- chapter rail labels ---------- */
  $$('.chapters li').forEach(li => li.dataset.label = li.textContent);

  /* ================= no GSAP or reduced motion: simple, static story ================= */
  if (!hasGsap || reduce) {
    $('.loader')?.remove();
    const shapeObs = new IntersectionObserver(es => es.forEach(en => en.isIntersecting && applyView(en.target, true)), { rootMargin: '-45% 0px -45% 0px' });
    $$('[data-shape]').forEach(el => shapeObs.observe(el));
    applyView($('.hero'), true);
    $$('.rv,.reveal-up').forEach(el => { el.style.opacity = 1; el.style.transform = 'none'; });
    const nav = $('.nav');
    addEventListener('scroll', () => { nav.classList.toggle('solid', scrollY > 40); $('.dock').classList.toggle('show', scrollY > innerHeight * .8 && $('#join').getBoundingClientRect().top > innerHeight); }, { passive: true });
  } else {
  /* ================= full cinematic version ================= */
  gsap.registerPlugin(ScrollTrigger, ...(window.SplitText ? [SplitText] : []));
  // mobile address bar show/hide must not re-measure every pin mid-scroll
  ScrollTrigger.config({ ignoreMobileResize: true });
  root.classList.add('pin-ok');

  /* smooth scroll */
  let lenis = null;
  if (window.Lenis) {
    lenis = new Lenis({ lerp: .085, wheelMultiplier: 1, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  onMenu = o => lenis && (o ? lenis.stop() : lenis.start());
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const id = a.getAttribute('href'); if (id.length < 2) return;
    const t = $(id); if (!t) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(t, { offset: id === '#top' ? 0 : -20, duration: 1.8 }); else t.scrollIntoView({ behavior: 'smooth' });
  }));

  /* text splitting */
  const splitLines = $$('.split-lines').map(el => new SplitText(el, { type: 'lines', mask: 'lines', linesClass: 'ln' }));
  const manifesto = new SplitText('.manifesto', { type: 'words', wordsClass: 'w' });
  const statement = new SplitText('.statement', { type: 'words', wordsClass: 'w' });

  /* loader + intro */
  const heroSplit = splitLines[0];
  gsap.set(heroSplit.lines, { yPercent: 110 });
  gsap.set('.hero .reveal-up', { opacity: 0, y: 40 });
  const num = $('.loader-num span');
  const counter = { v: 0 };
  const intro = gsap.timeline({ paused: true })
    .to('.loader', { yPercent: -100, duration: 1.2, ease: 'expo.inOut' })
    .add(() => applyView($('.hero')), '-=.9')
    .to(heroSplit.lines, { yPercent: 0, duration: 1.4, stagger: .11, ease: 'expo.out' }, '-=.55')
    .to('.hero .reveal-up', { opacity: 1, y: 0, duration: 1.2, stagger: .1, ease: 'expo.out' }, '-=1.1')

  Field && (Field.view.alpha = 0);
  gsap.to(counter, { v: 100, duration: 1.6, ease: 'power2.inOut', onUpdate: () => num.textContent = Math.round(counter.v) });
  Promise.all([document.fonts.ready, new Promise(r => setTimeout(r, 1700))]).then(() => { ScrollTrigger.refresh(); intro.play(); });

  /* progress, nav, chapters, dock */
  const nav = $('.nav'), dock = $('.dock'), pins = $$('.vision,.work,.journey');
  let lastY = 0;
  ScrollTrigger.create({ start: 0, end: 'max', onUpdate: s => {
    root.style.setProperty('--sp', s.progress.toFixed(4));
    const y = s.scroll();
    nav.classList.toggle('solid', y > 40);
    nav.classList.toggle('hide', y > innerHeight && y > lastY && !menu.classList.contains('open'));
    lastY = y;
    // hide while a pinned chapter fills the screen, so the button never sits on top of its text
    const pinnedNow = pins.some(el => { const b = el.getBoundingClientRect(); return b.top <= 1 && b.bottom >= innerHeight - 1; });
    dock.classList.toggle('show', y > innerHeight * .8 && !pinnedNow && $('#join').getBoundingClientRect().top > innerHeight);
  } });
  const navLinks = $$('#menu a');
  const rail = $$('.chapters li');
  $$('main section[id]').forEach(sec => ScrollTrigger.create({ trigger: sec, start: 'top 50%', end: 'bottom 50%', onToggle: s => {
    if (!s.isActive) return;
    navLinks.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + sec.id));
    rail.forEach(li => li.classList.toggle('on', li.dataset.for === sec.id));
  } }));

  /* hero exit */
  gsap.to('.hero-in,.hero-foot', { yPercent: -18, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });


  const mm = gsap.matchMedia();
  let workSync = () => {};

  /* vision: pinned word-by-word manifesto */
  mm.add('(min-width: 0px)', () => {
    gsap.set(manifesto.words, { opacity: .14 });
    gsap.set('.manifesto-foot', { opacity: 0, y: 20 });
    const tl = gsap.timeline({ scrollTrigger: { trigger: '.vision', start: 'top top', end: '+=140%', pin: true, scrub: 1, anticipatePin: 1 } });
    tl.to(manifesto.words, { opacity: 1, duration: 1, stagger: .16, ease: 'sine.inOut' })
      .to('.manifesto-foot', { opacity: 1, y: 0, duration: 1, ease: 'power2.out' }, '-=.6');
  });

  /* work: pinned stack of three panels, each with its own shape */
  mm.add('(min-width: 0px)', () => {
    const work = $('.work'), panels = $$('.wp'), dots = $$('.work-dots li');
    work.classList.add('pinned');
    gsap.set(panels.slice(1), { opacity: 0, y: 80 });
    let idx = -1;
    const show = i => { if (i === idx) return; idx = i; applyView(panels[i]); };
    workSync = () => { idx = -1; show(Math.min(2, Math.floor((tl.scrollTrigger ? tl.scrollTrigger.progress : 0) * 2.999))); };
    const tl = gsap.timeline({ scrollTrigger: {
      trigger: work, start: 'top top', end: '+=240%', pin: true, scrub: .8, anticipatePin: 1,
      onToggle: s => s.isActive && show(Math.min(2, Math.floor(s.progress * 3))),
      onUpdate: s => {
        if (s.isActive) show(Math.min(2, Math.floor(s.progress * 2.999)));
        dots.forEach((d, i) => d.style.setProperty('--f', Math.min(1, Math.max(0, s.progress * 3 - i))));
      } } });
    tl.to(panels[0], { opacity: 0, y: -60, duration: .7, ease: 'power2.in' }, 1)
      .to(panels[1], { opacity: 1, y: 0, duration: .8, ease: 'power2.out' }, 1.75)
      .to(panels[1], { opacity: 0, y: -60, duration: .7, ease: 'power2.in' }, 2.8)
      .to(panels[2], { opacity: 1, y: 0, duration: .8, ease: 'power2.out' }, 3.55)
      .to({}, { duration: .8 });
    return () => work.classList.remove('pinned');
  });

  /* role: statement + marquee */
  gsap.from(statement.words, { opacity: .12, duration: 1, stagger: .12, ease: 'sine.inOut', scrollTrigger: { trigger: '.statement', start: 'top 80%', end: 'bottom 45%', scrub: 1 } });
  gsap.fromTo('.mq-track', { xPercent: 0 }, { xPercent: -40, ease: 'none', scrollTrigger: { trigger: '.marquee', start: 'top bottom', end: 'bottom top', scrub: true } });

  /* split-line titles reveal */
  splitLines.slice(1).forEach(sp => {
    gsap.from(sp.lines, { yPercent: 110, duration: 1.4, stagger: .1, ease: 'expo.out', scrollTrigger: { trigger: sp.elements[0], start: 'top 85%' } });
  });

  /* generic reveals */
  ScrollTrigger.batch('.rv', { start: 'top 88%', once: true, onEnter: els => gsap.to(els, { opacity: 1, y: 0, duration: 1.2, stagger: .08, ease: 'expo.out' }) });

  /* org chart */
  gsap.from('.node', { opacity: 0, y: 50, scale: .96, duration: 1.2, stagger: .12, ease: 'expo.out', scrollTrigger: { trigger: '.org', start: 'top 75%' } });
  gsap.from('.coop-tag', { opacity: 0, scale: .8, duration: .8, delay: .8, ease: 'back.out(2)', scrollTrigger: { trigger: '.org', start: 'top 75%' } });

  /* streams draw in */
  $$('.st .core,.st .halo').forEach(p => {
    const L = 1300; p.style.strokeDasharray = L;
    gsap.fromTo(p, { strokeDashoffset: L }, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: '.streams', start: 'top 85%', end: 'center 50%', scrub: true } });
  });

  /* journey: horizontal travel along the railway */
  mm.add('(min-width: 0px)', () => {
    const track = $('.j-track'), train = $('.j-train'), line = $('.j-line');
    const dist = () => Math.max(0, track.scrollWidth - innerWidth);
    const tl = gsap.timeline({ scrollTrigger: { trigger: '.journey', start: 'top top', end: () => '+=' + (dist() + innerHeight * .6), pin: true, scrub: .8, anticipatePin: 1, invalidateOnRefresh: true } });
    tl.to(track, { x: () => -dist(), ease: 'none' }, 0)
      .to(train, { '--tx': () => line.offsetWidth - 14 + 'px', ease: 'none' }, 0);
    gsap.from('.phase', { opacity: 0, y: 60, stagger: .12, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: '.journey', start: 'top 70%' } });
  });

  /* principles numbers drift */
  gsap.utils.toArray('.pr-n').forEach(n => gsap.from(n, { yPercent: 60, opacity: 0, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: n, start: 'top 90%' } }));

  /* paths cards */
  gsap.from('.path', { opacity: 0, y: 60, rotateX: -12, stagger: .12, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: '.paths', start: 'top 85%' } });

  /* shape changes: whichever section (or its pin spacer) covers the middle of the screen */
  const shapeSecs = $$('main section[data-shape], main section.work');
  let lastSec = null;
  const pickShape = () => {
    if (intro.progress() < .5) return;
    const mid = innerHeight / 2;
    for (const el of shapeSecs) {
      const box = (el.parentElement.classList.contains('pin-spacer') ? el.parentElement : el).getBoundingClientRect();
      if (box.top <= mid && box.bottom > mid) {
        if (el !== lastSec) { lastSec = el; if (el.dataset.shape) applyView(el); else workSync(); }
        return;
      }
    }
  };
  ScrollTrigger.create({ start: 0, end: 'max', onUpdate: pickShape });
  intro.eventCallback('onComplete', () => { $('.loader').style.display = 'none'; pickShape(); });
  ScrollTrigger.sort();

  addEventListener('load', () => ScrollTrigger.refresh());
  }
}
