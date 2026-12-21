/* VilPower cinematic pages: shared behaviour. Sections a page does not have are skipped.
   `cine` = full scroll-driven motion. Without it (reduced motion, very short
   screens, missing libraries) every section renders in its finished state. */
(() => {
  'use strict';
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const short = matchMedia('(max-height: 520px)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasGsap = !!(window.gsap && window.ScrollTrigger);
  const cine = hasGsap && !reduce.matches && !short.matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  // The two modes use different layouts, so switching preference reloads.
  [reduce, short].forEach(q => q.addEventListener('change', () => location.reload()));
  root.classList.add('ready');
  if (cine) { root.classList.add('cine'); gsap.registerPlugin(ScrollTrigger); }

  /* Smooth scroll ---------------------------------------------------------- */
  let lenis = null;
  if (cine && window.Lenis) {
    lenis = new Lenis({ lerp: 0.1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  const header = $('#header');
  const scrollToY = y => lenis ? lenis.scrollTo(y, { duration: 1.4 }) : scrollTo({ top: y, behavior: reduce.matches ? 'auto' : 'smooth' });
  const goTo = id => {
    const el = document.getElementById(id);
    if (!el) return;
    const pad = id === 'top' ? 0 : id === 'enquiry' ? 104 : 71;
    scrollToY(id === 'top' ? 0 : el.getBoundingClientRect().top + scrollY - pad);
    if (id === 'enquiry') $('#f-name').focus({ preventScroll: true });
    else { el.setAttribute('tabindex', '-1'); el.style.outline = 'none'; el.focus({ preventScroll: true }); }
  };
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented) return;
    e.preventDefault();
    if (a.dataset.interest) $('#f-interest').value = a.dataset.interest;
    const wasOpen = menu.classList.contains('is-open');
    setMenu(false); setMega(false);
    const id = a.getAttribute('href').slice(1);
    history.replaceState(null, '', id === 'top' ? location.pathname + location.search : '#' + id);
    setTimeout(() => goTo(id), wasOpen ? 250 : 0);
  });

  /* Header, mega menu, mobile menu ----------------------------------------- */
  const onScroll = () => header.classList.toggle('is-solid', scrollY > 40 || mega.classList.contains('is-open'));
  const mega = $('#mega'), megaBtn = $('#megaBtn');
  let megaTimer;
  function setMega(open) {
    clearTimeout(megaTimer);
    mega.classList.toggle('is-open', open);
    megaBtn.setAttribute('aria-expanded', open);
    onScroll();
  }
  megaBtn.addEventListener('click', e => {
    // A mouse already opened it on hover, so a mouse click must not close it again.
    setMega(fine && e.detail ? true : !mega.classList.contains('is-open'));
  });
  if (fine) {
    [megaBtn, mega].forEach(el => {
      el.addEventListener('mouseenter', () => setMega(true));
      el.addEventListener('mouseleave', () => { megaTimer = setTimeout(() => setMega(false), 220); });
    });
  }
  header.addEventListener('focusout', e => {
    if (mega.classList.contains('is-open') && e.relatedTarget && !mega.contains(e.relatedTarget) && e.relatedTarget !== megaBtn) setMega(false);
  });
  addEventListener('scroll', onScroll, { passive: true });

  const menu = $('#menu'), burger = $('#burger');
  function setMenu(open) {
    if (open === menu.classList.contains('is-open')) return;
    menu.classList.toggle('is-open', open);
    menu.inert = !open;
    $('main').inert = $('.footer').inert = open;
    burger.setAttribute('aria-expanded', open);
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    document.body.style.overflow = open ? 'hidden' : '';
    if (lenis) open ? lenis.stop() : lenis.start();
    if (open && cine) gsap.fromTo('.menu nav a', { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: .6, stagger: .06, delay: .15, ease: 'power3.out' });
  }
  burger.addEventListener('click', () => setMenu(!menu.classList.contains('is-open')));
  matchMedia('(min-width: 1081px)').addEventListener('change', e => e.matches && setMenu(false));
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (menu.classList.contains('is-open')) { setMenu(false); burger.focus(); }
    if (mega.classList.contains('is-open')) { setMega(false); megaBtn.focus(); }
  });
  onScroll();

  // Current section in the nav
  const navItems = $$('[data-nav]');
  const spots = navItems.map(n => ({ n, el: document.getElementById(n.dataset.nav) }));
  const spy = () => {
    if (!spots.length) return;
    let cur = spots[0].n;
    for (const { n, el } of spots) if (n.dataset.nav !== 'top' && el.getBoundingClientRect().top < innerHeight * .4) cur = n;
    navItems.forEach(n => n.classList.toggle('is-current', n === cur));
  };
  addEventListener('scroll', spy, { passive: true });

  /* Hero: the word is a clip path over the film ----------------------------- */
  const stage = $('#stage'), typeBox = $('#heroType'), media = $('#heroMedia');
  const glyphs = $$('#wordClip path');
  const oGlyph = $('#heroO path');
  // Each page describes its own word on #wordClip, in glyph units:
  // total width, letters in the first row, the solid-coloured letter, and the
  // pivot (centre x, y, width, height of the solid stem of "I") the zoom goes through.
  const word = $('#wordClip').dataset;
  const WIDTH = +word.width, SOLID = +word.solid;
  const BASE = i => i < +word.row ? 688 : 1438;
  const PIVOT = (([x, y, w, h]) => ({ x, y, w, h }))(word.pivot.split(' ').map(Number));
  const hero = { zoom: 0, grow: glyphs.map(() => cine ? 0 : 1) };
  let geo = null, lastKey = '';

  function measure() {
    const s = stage.getBoundingClientRect(), b = typeBox.getBoundingClientRect();
    geo = { x: b.left - s.left, y: b.top - s.top, s: b.width / WIDTH, vw: s.width, vh: media.offsetHeight };
    geo.end = Math.max(geo.vw / PIVOT.w, geo.vh / PIVOT.h) * 1.12;
    lastKey = '';
    drawHero();
  }
  function drawHero() {
    if (!geo) return;
    const key = hero.zoom.toFixed(5) + hero.grow.map(g => g.toFixed(3)).join();
    if (key === lastKey) return;
    lastKey = key;
    const z = hero.zoom, s = geo.s * Math.pow(geo.end / geo.s, z), move = z * z * (3 - 2 * z);
    const cx = lerp(geo.x + PIVOT.x * geo.s, geo.vw / 2, move);
    const cy = lerp(geo.y + PIVOT.y * geo.s, geo.vh / 2, move);
    const tx = cx - PIVOT.x * s, ty = cy - PIVOT.y * s;
    glyphs.forEach((p, i) => {
      const g = Math.max(hero.grow[i], .0001);
      const m = `matrix(${s} 0 0 ${s * g} ${tx} ${ty + s * BASE(i) * (1 - g)})`;
      p.setAttribute('transform', m);
      if (i === SOLID) oGlyph.setAttribute('transform', m);
    });
    // Fully open: drop the clip so the film plays unmasked.
    media.style.clipPath = z > .999 ? 'none' : '';
  }
  measure();
  document.fonts && document.fonts.ready.then(measure);
  addEventListener('load', measure);
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(measure, 60); });

  /* Film: loaded after the page, paused off screen --------------------------- */
  const film = $('#film'), toggle = $('#filmToggle');
  let userPaused = false, stageVisible = true;
  const saveData = navigator.connection && navigator.connection.saveData;
  const syncFilm = () => {
    if (!film.src) return;
    if (!userPaused && stageVisible) film.play().catch(() => {}); else film.pause();
  };
  const loadFilm = () => {
    if (film.src) return;
    film.src = innerWidth <= 700 ? film.dataset.srcSmall : film.dataset.src;
    film.addEventListener('playing', () => film.classList.add('is-ready'), { once: true });
    syncFilm();
  };
  const markPaused = () => {
    stage.classList.toggle('is-paused', userPaused);
    toggle.setAttribute('aria-label', userPaused ? 'Play film' : 'Pause film');
  };
  toggle.addEventListener('click', () => { userPaused = !userPaused; markPaused(); loadFilm(); syncFilm(); });
  if (cine && !saveData) {
    document.readyState === 'complete' ? loadFilm() : addEventListener('load', loadFilm);
  } else { userPaused = true; markPaused(); }
  new IntersectionObserver(([e]) => { stageVisible = e.isIntersecting; syncFilm(); }).observe(stage);
  $('#heroPlay').addEventListener('click', () => {
    if (!cine) { goTo('filmCopy'); return; }
    userPaused = false; markPaused(); loadFilm(); syncFilm();
    scrollToY($('#hero').offsetTop + ($('#hero').offsetHeight - innerHeight) * .84);
  });

  /* Loader and intro --------------------------------------------------------- */
  const loader = $('#loader');
  function intro() {
    const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
    tl.to(loader, { autoAlpha: 0, duration: .45, ease: 'power2.inOut', onComplete: () => loader.remove() }, 0);
    glyphs.forEach((_, i) => tl.to(hero.grow, { [i]: 1, duration: .95, onUpdate: drawHero }, .2 + i * .065));
    tl.fromTo('#heroTint', { opacity: 1 }, { opacity: .58, duration: 1.1, ease: 'power2.inOut' }, .8)
      .fromTo('.hero-foot > *', { y: 36, opacity: 0 }, { y: 0, opacity: 1, duration: .8, stagger: .1 }, .6)
      .fromTo('.hero-side span', { opacity: 0 }, { opacity: 1, duration: .8 }, .8)
      .fromTo('#heroPanel', { scaleY: 0 }, { scaleY: 1, transformOrigin: 'top', duration: 1.1 }, .1)
      .fromTo('.hero-rings svg', { scale: .6, opacity: 0, rotate: -40 }, { scale: 1, opacity: 1, rotate: 0, transformOrigin: 'center', duration: 1.2, stagger: .12 }, .7)
      .fromTo('#heroPlay', { scale: 0 }, { scale: 1, duration: .7, clearProps: 'transform' }, 1)
      .fromTo('.scroll-cue', { opacity: 0 }, { opacity: 1, duration: .6 }, 1.1);
  }
  if (cine) {
    let seen = false;
    try { seen = sessionStorage.vpSeen; sessionStorage.vpSeen = 1; } catch (_) {}
    if (seen || location.hash || scrollY > 100) { root.classList.add('no-loader'); intro(); }
    else {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      Promise.race([Promise.all([wait(1150), document.fonts.ready]), wait(1800)]).then(intro);
    }
  } else loader.remove();

  /* Scroll-driven motion ----------------------------------------------------- */
  // Hand finished elements back to CSS: .is-in lifts the hidden state, then inline styles go.
  const settle = els => gsap.utils.toArray(els).forEach(e => { e.classList.add('is-in'); gsap.set(e, { clearProps: 'all' }); });
  if (cine) {
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom bottom', scrub: true }
    });
    tl.to(['#heroContent', '#heroRings'], { y: -60, autoAlpha: 0, duration: .13 }, 0)
      .to(hero, { zoom: 1, duration: .62, ease: 'power1.inOut', onUpdate: drawHero }, 0)
      .to('#heroPanel', { opacity: 0, duration: .2 }, .12)
      .fromTo('.hero-media picture, .hero-media video', { scale: 1.12 }, { scale: 1, duration: .7 }, 0)
      .to('#heroTint', { backgroundColor: 'rgba(27,69,189,0)', duration: .32 }, .2)
      .to('#heroDim', { opacity: .42, duration: .12 }, .58)
      .set('#filmCopy', { visibility: 'visible' }, .6)
      .fromTo('#filmCopy h2 span', { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: .07, stagger: .035, ease: 'power2.out' }, .61)
      .fromTo('#filmToggle, .film-cue', { opacity: 0 }, { opacity: 1, duration: .06 }, .74)
      .to({}, { duration: .1 }, .9);

    ScrollTrigger.batch('[data-rv]', {
      start: 'top 88%', once: true,
      onEnter: els => gsap.to(els, { opacity: 1, y: 0, duration: .8, stagger: .1, ease: 'power3.out', onComplete: settle, onCompleteParams: [els] })
    });
    $$('[data-blur]').forEach(el => ScrollTrigger.create({
      trigger: el, start: 'top 90%', once: true,
      onEnter: () => {
        gsap.to(el, { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', duration: .8, ease: 'power3.out', onComplete: settle, onCompleteParams: [el] });
        const u = $('.u path', el);
        if (u) gsap.to(u, { strokeDashoffset: 0, duration: 1, delay: .5, ease: 'power2.inOut' });
      }
    }));
    $$('[data-shot]').forEach(el => {
      const img = $('img', el);
      ScrollTrigger.create({ trigger: el, start: 'top 82%', once: true, onEnter: () => gsap.to(el, { clipPath: 'inset(0 0 0% 0)', duration: 1.1, ease: 'power3.inOut', onComplete: settle, onCompleteParams: [el] }) });
      gsap.fromTo(img, { yPercent: -5, scale: 1.12 }, { yPercent: 5, scale: 1.12, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
    if ($('.quote-mark')) gsap.to('.quote-mark path', { strokeDashoffset: 0, duration: 1.6, stagger: .12, ease: 'power2.inOut', scrollTrigger: { trigger: '.quote-mark', start: 'top 80%' } });
    $$('.corner-ring, .about-ring, .contact-ring').forEach(el =>
      gsap.fromTo(el, { rotate: -26 }, { rotate: 26, ease: 'none', scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } }));

    $$('[data-count]').forEach(el => {
      const o = { v: 0 }, end = +el.dataset.count;
      ScrollTrigger.create({ trigger: el, start: 'top 90%', once: true, onEnter: () => gsap.to(o, { v: end, duration: 1.6, ease: 'power2.out', onUpdate: () => { el.textContent = Math.round(o.v); } }) });
    });

    if ($('#map')) ScrollTrigger.create({
      trigger: '#map', start: 'top 72%', once: true,
      onEnter: () => gsap.timeline({ onComplete: () => $('#map').classList.add('is-live') })
        .to('.home', { opacity: 1, duration: .5 })
        .to('.route', { opacity: 1, duration: .3, stagger: .15 }, .2)
        .to('.arc', { strokeDashoffset: 0, duration: 1.3, stagger: .15, ease: 'power2.inOut' }, .2)
        .from('.route circle', { attr: { r: 0 }, duration: .4, stagger: .15 }, 1.1)
        .add(() => settle('.route'))
    });

    // Workflow line fills as the stages pass
    if ($('#stages')) gsap.fromTo('#stages', { '--p': 0 }, { '--p': 1, ease: 'none', scrollTrigger: { trigger: '#stages', start: 'top 80%', end: 'top 30%', scrub: true } });

    // Rings drift slightly with the pointer
    if (fine) stage.addEventListener('pointermove', e => {
      const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
      gsap.to('.ring-small', { x: x * 34, y: y * 34, duration: 1, overwrite: 'auto' });
      gsap.to('.ring-big', { x: x * -26, y: y * -26, duration: 1, overwrite: 'auto' });
    });
  }

  /* Why: one active feature at a time, as in the reference --------------------- */
  const feats = $$('.feat');
  const stacked = matchMedia('(max-width: 900px)');
  const setFeats = () => feats.forEach((f, i) => f.classList.toggle('is-active', stacked.matches || i === 0));
  feats.forEach(f => ['mouseenter', 'focusin'].forEach(ev => f.addEventListener(ev, () => {
    if (!stacked.matches) feats.forEach(o => o.classList.toggle('is-active', o === f));
  })));
  stacked.addEventListener('change', setFeats);
  setFeats();

  /* Services carousel: Swiper loads when the section is near. Until then (or if it
     fails) the row is a native horizontal scroller. */
  const startCarousel = () => {
    const bar = $('#svcBar'), prev = $('#svcPrev'), next = $('#svcNext'), cards = $$('.card');
    const edge = () => Math.round(typeBox.getBoundingClientRect().left);
    const update = sw => {
      bar.style.transform = `scaleX(${lerp(.2, 1, clamp(sw.progress, 0, 1))})`;
      prev.disabled = sw.isBeginning; next.disabled = sw.isEnd;
      // Touch screens have no hover, so the leading card shows its photograph.
      if (!fine) cards.forEach((c, i) => c.classList.toggle('is-lit', i === (sw.isEnd ? cards.length - 1 : sw.activeIndex)));
    };
    const sw = new Swiper('#svcSwiper', {
      slidesPerView: 'auto', spaceBetween: innerWidth <= 640 ? 14 : 24, speed: cine ? 700 : 0, grabCursor: false,
      slidesOffsetBefore: edge(), slidesOffsetAfter: edge(), threshold: 6,
      a11y: { slideRole: 'listitem', wrapperLiveRegion: false },
      on: { init: update, setTranslate: update, slideChange: update, resize: s => { s.params.slidesOffsetBefore = s.params.slidesOffsetAfter = edge(); s.update(); } }
    });
    prev.addEventListener('click', () => sw.slidePrev());
    next.addEventListener('click', () => sw.slideNext());
    // Keyboard focus brings its card into view
    cards.forEach((c, i) => c.addEventListener('focus', () => {
      if (c.matches(':focus-visible')) { $('#svcSwiper').scrollLeft = 0; sw.slideTo(i); }
    }));
  };
  if ($('#services')) new IntersectionObserver(([e], io) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    const s = document.createElement('script');
    s.src = 'vendor/swiper.min.js'; s.onload = startCarousel;
    document.head.append(s);
  }, { rootMargin: '1500px 0px' }).observe($('#services'));

  /* Map: hovering a country isolates its route ---------------------------------- */
  const map = $('#map');
  $$('#countries li').forEach(li => {
    const r = $(`.route[data-c="${li.dataset.c}"]`);
    li.addEventListener('mouseenter', () => { map.classList.add('has-focus'); r.classList.add('is-on'); });
    li.addEventListener('mouseleave', () => { map.classList.remove('has-focus'); r.classList.remove('is-on'); });
  });
  if (map && !cine && !reduce.matches) map.classList.add('is-live');

  /* Industries ------------------------------------------------------------------- */
  const inds = $$('.ind'), float = $('#indFloat');
  inds.forEach(li => {
    const b = $('button', li);
    b.addEventListener('click', () => {
      const open = !li.classList.contains('is-open');
      inds.forEach(o => { const on = o === li && open; o.classList.toggle('is-open', on); $('button', o).setAttribute('aria-expanded', on); });
      float.classList.remove('is-on');
      if (cine) setTimeout(() => ScrollTrigger.refresh(), 550);
    });
    if (!fine) return;
    b.addEventListener('mouseenter', () => {
      if (li.classList.contains('is-open')) return;
      float.firstElementChild.style.backgroundImage = `url(${li.dataset.img})`;
      float.classList.add('is-on');
    });
    b.addEventListener('mouseleave', () => float.classList.remove('is-on'));
  });

  /* Testimonials ------------------------------------------------------------------ */
  const quotes = $$('.quote');
  let q = 0;
  const showQuote = d => {
    const from = quotes[q]; q = (q + d + quotes.length) % quotes.length;
    const to = quotes[q];
    quotes.forEach(x => { x.inert = x !== to; });
    $('#qCount').textContent = `${q + 1} / ${quotes.length}`;
    if (!cine) { from.classList.remove('is-on'); to.classList.add('is-on'); return; }
    gsap.killTweensOf(quotes.flatMap(x => [...x.children]));
    quotes.forEach(x => x !== from && x.classList.remove('is-on'));
    gsap.to(from.children, { opacity: 0, y: -24 * d, duration: .3, ease: 'power2.in', onComplete: () => {
      from.classList.remove('is-on'); to.classList.add('is-on');
      const [text, who, vid] = to.children;
      gsap.fromTo([text, who], { opacity: 0, y: 30 * d }, { opacity: 1, y: 0, duration: .7, stagger: .08, ease: 'power3.out' });
      gsap.fromTo(vid, { opacity: 1, y: 0, clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: .9, ease: 'power3.inOut' });
    } });
  };
  if (quotes.length) $('#qPrev').addEventListener('click', () => showQuote(-1));
  if (quotes.length) $('#qNext').addEventListener('click', () => showQuote(1));

  /* ePublishing: reflow demo ------------------------------------------------------- */
  const reader = $('#reader');
  if (reader) {
    const device = $('#device'), screen = $('#screen'), flow = $('#pageFlow'), fixed = $('#pageFixed');
    const size = $('#rd-size'), note = $('#rdNote'), count = $('#rdCount');
    const NOTES = {
      flow: "Text adapts to the screen and the reader's chosen size. Best for novels, non-fiction and text-led books.",
      fixed: 'Every element keeps its place and the whole page scales to fit. Best for picture books, comics and illustrated textbooks.'
    };
    const draw = () => {
      const mode = $('[name=rd-mode]:checked', reader).value;
      screen.style.setProperty('--rd', size.value + 'px');
      const s = Math.min(screen.clientWidth / 560, screen.clientHeight / 720);
      fixed.style.transform = `scale(${s}) translate(-50%, -50%)`;
      const pages = Math.max(1, Math.ceil(flow.scrollHeight / (flow.clientHeight)));
      count.textContent = mode === 'fixed' ? 'Page 12, scaled to ' + Math.round(s * 100) + '%' : `${pages} ${pages === 1 ? 'page' : 'pages'} at this size`;
    };
    reader.addEventListener('input', () => {
      const mode = $('[name=rd-mode]:checked', reader).value;
      device.dataset.dev = $('[name=rd-dev]:checked', reader).value;
      screen.classList.toggle('is-fixed', mode === 'fixed');
      flow.setAttribute('aria-hidden', mode === 'fixed'); fixed.setAttribute('aria-hidden', mode !== 'fixed');
      size.disabled = mode === 'fixed'; size.parentElement.classList.toggle('is-off', size.disabled);
      if (note.textContent !== NOTES[mode]) note.textContent = NOTES[mode];
      draw();
    });
    new ResizeObserver(draw).observe(screen);
  }

  /* Pointer: custom cursor, industry preview, magnetic buttons ---------------------- */
  if (fine && cine) {
    const cursor = $('#cursor'), text = $('span', cursor);
    const cx = gsap.quickTo(cursor, 'x', { duration: .25, ease: 'power3' }), cy = gsap.quickTo(cursor, 'y', { duration: .25, ease: 'power3' });
    const fx = gsap.quickTo(float, 'x', { duration: .6, ease: 'power3' }), fy = gsap.quickTo(float, 'y', { duration: .6, ease: 'power3' });
    addEventListener('pointermove', e => {
      cursor.classList.add('is-on');
      cx(e.clientX); cy(e.clientY);
      fx(clamp(e.clientX + 36, innerWidth * .56, innerWidth - 420)); fy(clamp(e.clientY - 106, 0, innerHeight - 220));
      const t = e.target.closest ? e.target.closest('[data-cursor]') : null;
      cursor.classList.toggle('is-label', !!t);
      text.textContent = t ? t.dataset.cursor : '';
      cursor.classList.toggle('is-hidden', !t && !!(e.target.closest && e.target.closest('a,button,input,select,textarea')));
    }, { passive: true });
    document.addEventListener('mouseleave', () => cursor.classList.remove('is-on'));
    $$('[data-magnetic]').forEach(b => {
      b.addEventListener('pointermove', e => {
        const r = b.getBoundingClientRect();
        gsap.to(b, { x: (e.clientX - r.left - r.width / 2) * .22, y: (e.clientY - r.top - r.height / 2) * .32, duration: .3 });
      });
      b.addEventListener('pointerleave', () => gsap.to(b, { x: 0, y: 0, duration: .6, ease: 'elastic.out(1,.5)' }));
    });
  }

  /* Enquiry form: posts to the site's existing /api/submit ---------------------------- */
  const form = $('#enquiry'), status = $('#fStatus'), send = $('#fSend');
  const rules = {
    name: v => v ? '' : 'Enter your name.',
    email: v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Enter an email address like name@company.com.',
    role: v => v ? '' : 'Enter your role.',
    message: v => v ? '' : 'Tell us briefly what you need.'
  };
  const check = n => {
    const f = form.elements[n], msg = rules[n](f.value.trim());
    f.setAttribute('aria-invalid', !!msg);
    $('#e-' + n).textContent = msg;
    return !msg;
  };
  Object.keys(rules).forEach(n => form.elements[n].addEventListener('input', () => {
    if (form.elements[n].getAttribute('aria-invalid') === 'true') check(n);
  }));
  const fail = d => {
    const body = `Name: ${d.name}\nRole: ${d.role}\nCompany: ${d.company}\nInterested in: ${d.interest}\n\n${d.message}`;
    const a = document.createElement('a');
    a.href = `mailto:contact@vilpower.com?subject=${encodeURIComponent('Website enquiry')}&body=${encodeURIComponent(body)}`;
    a.textContent = 'Send it by email instead';
    status.classList.add('is-bad');
    status.replaceChildren('Your enquiry could not be delivered. ', a, '.');
  };
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const bad = Object.keys(rules).filter(n => !check(n));
    status.textContent = ''; status.classList.remove('is-bad');
    if (bad.length) { form.elements[bad[0]].focus(); return; }
    const d = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, v.trim()]));
    if (d.website) return;                          // honeypot
    send.disabled = true; status.textContent = 'Sending…';
    try {
      const r = await fetch('/api/submit', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          respondent: { name: d.name, designation: d.role, email: d.email, department: d.company },
          selectedPages: [form.dataset.page || 'Homepage enquiry'],
          sections: { enquiry: { interest: d.interest, company: d.company, message: d.message } }
        })
      });
      const j = await r.json();
      // The API answers success even when no email went out, so check that too.
      if (!r.ok || !j.success || j.emailSent === false) return fail(d);
      status.textContent = `Thank you. Your enquiry has been sent${j.referenceId ? ` (reference ${j.referenceId})` : ''}.`;
      form.reset();
    } catch (_) { fail(d); } finally { send.disabled = false; }
  });

  $('#year').textContent = new Date().getFullYear();
  if (cine) addEventListener('load', () => ScrollTrigger.refresh());
  if (location.hash.length > 1) addEventListener('load', () => setTimeout(() => {
    const el = document.getElementById(location.hash.slice(1));
    if (el) { const y = el.getBoundingClientRect().top + scrollY - 71; lenis ? lenis.scrollTo(y, { immediate: true }) : scrollTo(0, y); }
  }, 50));
})();
