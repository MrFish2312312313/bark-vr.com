// rats-api.js - how bark-vr.com/rats and /rat-outfits talk to the Rat Stream: through the Creations Server's tunnel
// (backend-url.json's `creationsUrl`), which only lets the public calls through.
window.RatApi = (() => {
  let base = null;
  async function find(again) {
    if (base && !again) return base;
    const q = new URLSearchParams(location.search).get('creations');   // testing on this computer only
    if (q && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(q)) return (base = q);
    const j = await (await fetch('/backend-url.json?t=' + Date.now())).json();
    if (!j.creationsUrl) throw new Error('no address');
    return (base = String(j.creationsUrl).replace(/\/$/, ''));
  }
  // call('state') reads, call('ask', {id}) or call('midi', file) sends. Errors carry a message people can read.
  async function call(what, data, query) {
    const sleep = Object.assign(new Error('The choir is asleep right now. Try again later.'), { asleep: true });
    let r, j;
    try {
      const url = `${await find()}/api/rats/${what}${query ? '?' + new URLSearchParams(query) : ''}`;
      r = await fetch(url, data === undefined ? {} : { method: 'POST', body: data instanceof Blob ? data : JSON.stringify(data) });
      j = await r.json();
    } catch (e) { base = null; throw sleep; }
    if (!r.ok) throw j.asleep || r.status >= 500 && !j.closed ? sleep : Object.assign(new Error(j.error || 'That did not work.'), { closed: !!j.closed });
    return j;
  }
  return { call, picture: async (id) => `${await find()}/api/rats/look?id=${encodeURIComponent(id)}` };
})();
