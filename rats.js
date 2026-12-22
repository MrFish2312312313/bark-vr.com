// rats.js - bark-vr.com/rats: watch the Rat Choir, pick songs, change the outfits.
(() => {
  const $ = (id) => document.getElementById(id), { call, picture } = window.RatApi;
  const make = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  let video = null, state = null, setsKey = '', search = { q: '', page: 0 }, turn = 0, hide = 0, firstSongs = false;

  function toast(text) {
    const t = $('rtToast'); t.textContent = text; t.classList.add('is-up');
    clearTimeout(hide); hide = setTimeout(() => t.classList.remove('is-up'), 5000);
  }
  async function press(btn, job) {   // one press at a time, and every answer is shown
    btn.disabled = true;
    try { toast(await job()); } catch (e) { toast(e.message); }
    btn.disabled = false; refresh();
  }

  // ── The stream and the line ──────────────────────────────────────────────────────────────────
  function show(s) {
    state = s;
    if (s.video !== video) {
      video = s.video; $('rtShow').classList.toggle('no-video', !video); $('rtVideo').hidden = !video;
      $('rtVideo').replaceChildren(...(/^[\w-]{11}$/.test(video) ? [make('iframe', { src: `https://www.youtube-nocookie.com/embed/${video}`, title: 'Rat Choir live stream', allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowFullscreen: true, referrerPolicy: 'strict-origin-when-cross-origin' })] : []));
    }
    $('rtNow').textContent = s.now ? s.now.name : 'Between songs'; $('rtBy').textContent = (s.now && s.now.by) || '';
    $('rtLine').replaceChildren(...s.waiting.map((w) => make('li', { textContent: w.name })));
    $('rtEmpty').hidden = !!s.waiting.length; $('rtSkip').disabled = !s.now; $('rtCancel').hidden = !s.mine;
    const o = s.outfits;
    $('rtWear').textContent = !o.on ? 'Outfits are turned off right now.' : o.shuffle ? `Wearing ${o.name}. They change every song.` : `Wearing ${o.name}.`;
    marks(); lessons(s);
  }
  function closed(e) {
    $('rtClosed').textContent = e.message; $('rtClosed').hidden = false;
    for (const id of ['rtShow', 'songs', 'outfits']) $(id).hidden = true;
  }
  let running = false;
  async function refresh() {
    if (running) return; running = true;
    try {
      const s = await call('state'); $('rtClosed').hidden = true;
      for (const id of ['rtShow', 'songs', 'outfits']) $(id).hidden = false;
      show(s); await sets(); if (!firstSongs) { firstSongs = true; find('', 0); }
    } catch (e) { closed(e); }
    running = false;
  }

  // ── Songs ────────────────────────────────────────────────────────────────────────────────────
  const placed = (r) => (r.place === 1 ? `"${r.name}" is up next.` : `"${r.name}" is number ${r.place} in line.`);
  async function find(q, page) {
    const mine = ++turn; $('rtFound').textContent = q ? 'Searching...' : 'Rat World songs'; $('rtMore').disabled = true;
    try {
      const r = await call('search', undefined, { q, page }); if (mine !== turn) return; search = { q, page };
      const rows = r.hits.map((h) => {
        const b = make('button', { type: 'button', className: 'rt-btn', textContent: 'Sing it' }); b.setAttribute('aria-label', `Sing ${h.name}`);
        b.onclick = () => press(b, async () => placed(await call('ask', { id: h.id })));
        return make('li', {}, make('span', {}, make('strong', { textContent: h.name }), make('small', { textContent: h.note || '' })), b);
      });
      if (page) $('rtHits').append(...rows); else $('rtHits').replaceChildren(...rows);
      if (q) $('rtFound').textContent = r.total ? `${r.total.toLocaleString('en-US')} ${r.total === 1 ? 'song' : 'songs'} found` : 'Nothing found. Try fewer words.';
      else if (r.hits.some((h) => h.id.startsWith('up'))) $('rtFound').textContent = 'Rat World songs, and songs people sent in';
      $('rtMore').hidden = page + 1 >= r.pages;
    } catch (e) { if (mine === turn) { $('rtFound').textContent = e.message; if (!q) firstSongs = false; } }
    $('rtMore').disabled = false;
  }
  $('rtForm').onsubmit = (e) => { e.preventDefault(); find($('rtQ').value.trim(), 0); };
  $('rtMore').onclick = () => find(search.q, search.page + 1);
  const AUDIO = /\.(mp3|wav|m4a|ogg|flac)$/i;
  let sending = false, told = 0;
  $('rtFile').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const sound = AUDIO.test(f.name), most = sound ? 25 : 2;
    if (!sound && !/\.midi?$/i.test(f.name)) return toast(state && state.mp3 ? 'Send a MIDI or MP3 file.' : 'Send a MIDI file. Its name ends in .mid.');
    if (sound && !(state && state.mp3)) return toast('The choir is not taking MP3s right now. Send a MIDI file instead.');
    if (f.size > most * 1e6) return toast(`That file is too big. The limit is ${most} MB.`);
    sending = true; learning('Sending your song...');
    await press(e.target, async () => { try { const r = await call(sound ? 'mp3' : 'midi', f, { name: f.name.slice(0, 200) }); return r.learning ? 'Got it. Your song is saved, and the rats will learn it.' : placed(r); } finally { sending = false; learning(''); } });
  };
  function learning(text) { $('rtLearn').textContent = text; $('rtLearn').hidden = !text; }
  function lessons(s) {   // how an MP3 this visitor sent is doing
    $('rtSend').textContent = s.mp3 ? 'Send a MIDI or MP3' : 'Send a MIDI file'; $('rtFile').accept = s.mp3 ? '.mid,.midi,.mp3,.wav,.m4a,.ogg,.flac' : '.mid,.midi';
    const l = s.learning; if (sending) return;
    const all = s.lessons, card = 'The computer is busy, so learning waits a bit.';
    learning(l && l.percent >= 0 ? (l.stuck ? `Your song is saved. ${card}` : l.ahead ? `Your song is saved. ${l.ahead === 1 ? 'One song is' : `${l.ahead} songs are`} ahead of it, then the rats learn it.` : `The rats are learning your song: ${l.percent}%. It goes in line by itself.`)
      : all ? (all.stuck ? card : `The rats are learning a new song by ear: ${all.percent}%.${all.more ? ` ${all.more} more ${all.more === 1 ? 'waits' : 'wait'} after it.` : ''}`) : '');
    if (l && l.at && l.at !== told) { told = l.at; toast(l.error || placed(l)); }
  }
  $('rtSkip').onclick = (e) => press(e.currentTarget, async () => { const r = await call('skip', {}); return r.done ? `Skipped "${r.name}".` : `${r.left} more ${r.left === 1 ? 'vote' : 'votes'} to skip "${r.name}".`; });
  $('rtCancel').onclick = (e) => press(e.currentTarget, async () => `Took "${(await call('cancel', {})).name}" out of the line.`);

  // ── Outfits ──────────────────────────────────────────────────────────────────────────────────
  let setsAt = 0;
  async function sets() {
    if (Date.now() - setsAt < 60000) return;
    const { sets: list } = await call('sets'); setsAt = Date.now(); const key = JSON.stringify(list); if (key === setsKey) return; setsKey = key;
    $('rtSets').replaceChildren(...await Promise.all(list.map(async (s) => {
      const put = (text, one) => { const b = make('button', { type: 'button', className: 'rt-btn', textContent: text }); b.setAttribute('aria-label', `${text}: ${s.name}`); b.onclick = () => press(b, async () => `${one ? 'One rat is' : 'The rats are'} changing into ${(await call('wear', { id: s.id, ...(one ? { one: true } : {}) })).name}.`); return b; };
      const b = s.one ? make('div', { className: 'rt-two' }, put('Change 1 rat', true), put('Change all rats')) : put('Put it on');
      const img = make('img', { alt: '', loading: 'lazy', src: await picture(s.id) }); img.onerror = () => img.remove();
      const li = make('li', {}, make('div', { className: 'rt-pic' }, img), make('div', {}, make('span', {}, make('strong', { textContent: s.name }), ...(s.mix ? [make('small', { textContent: 'Every rat from a different set' })] : s.one ? [make('small', { textContent: `One rat${s.by ? ` by ${s.by}` : ''}, for one rat or all of them` })] : s.by ? [make('small', { textContent: `Made by ${s.by}` })] : [])), b)); li.dataset.id = s.id; return li;
    })));
    marks();
  }
  function marks() {
    const o = state && state.outfits; if (!o) return;
    for (const li of $('rtSets').children) {
      const on = o.on && li.dataset.id === o.id, all = li.querySelectorAll('button');
      li.classList.toggle('is-on', on); for (const b of all) { b.hidden = !o.on || !o.open || (all.length > 1 && b === all[0] && !(o.v >= 2)); if (all.length === 1) { b.textContent = on ? 'Wearing' : 'Put it on'; b.setAttribute('aria-pressed', on); } }
    }
  }

  refresh(); setInterval(() => { if (!document.hidden) refresh(); }, 6000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();
