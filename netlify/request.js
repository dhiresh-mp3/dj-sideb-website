// Guest submits a song. Adds a vote if it already exists. Returns queue position + 10.
const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SECRET_KEY;
const H = { apikey: KEY, 'content-type': 'application/json', Prefer: 'return=representation' };
const json = (s, b) => ({ statusCode: s, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });

async function db(path, opt = {}) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: H, ...opt });
  const text = await r.text();
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${text}`);
  return text ? JSON.parse(text) : [];
}

exports.handler = async (event) => {
  // Test check: open the function URL in a browser. Shows only true/false, never the values.
  if (event.httpMethod === 'GET') {
    try {
      const r = await fetch(`${URL_}/rest/v1/requests?select=id&limit=1`, { headers: H });
      return json(200, { hasUrl: !!URL_, hasKey: !!KEY, status: r.status, body: await r.text() });
    } catch (e) { return json(200, { hasUrl: !!URL_, hasKey: !!KEY, error: String(e) }); }
  }
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only' });

  let body; try { body = JSON.parse(event.body); } catch { return json(400, { error: 'bad request' }); }
  const ev = String(body.event || 'party').toLowerCase();
  const id = String(body.trackId || '');
  if (!/^[a-z0-9-]{1,30}$/.test(ev) || !/^\d{1,12}$/.test(id)) return json(400, { error: 'bad input' });

  try {
    const existing = await db(`requests?event=eq.${ev}&track_id=eq.${id}&select=*`);
    let row = existing[0];
    if (row) {
      const patch = row.status === 'played'
        ? { status: 'pending', votes: 1, created_at: new Date().toISOString() }
        : { votes: row.votes + 1 };
      row = (await db(`requests?id=eq.${row.id}`, { method: 'PATCH', body: JSON.stringify(patch) }))[0];
    } else {
      const t = await (await fetch('https://api.deezer.com/track/' + id)).json();
      if (!t || t.error) return json(404, { error: 'song not found' });

      // Your saved BPM / genre (shared across all events) comes first
      let mem = {};
      try { mem = (await db(`song_memory?track_id=eq.${id}&select=bpm,genre`))[0] || {}; } catch {}

      let genre = mem.genre || null;
      if (!genre) {
        try {
          const a = await (await fetch('https://api.deezer.com/album/' + t.album.id)).json();
          genre = a.genres?.data?.[0]?.name || null;
        } catch {}
      }
      const bpm = mem.bpm || (t.bpm ? Math.round(t.bpm) : null);

      const ins = await db('requests', { method: 'POST', body: JSON.stringify({
        event: ev, track_id: id, title: t.title_short || t.title, artist: t.artist?.name || '',
        cover: t.album?.cover_small || null, bpm, genre
      })});
      row = ins[0];
    }
    const ahead = await db(`requests?event=eq.${ev}&status=neq.played&created_at=lte.${encodeURIComponent(row.created_at)}&select=id`);
    return json(200, { position: ahead.length + 10, title: row.title, artist: row.artist });
  } catch (e) { return json(500, { error: 'could not save request', detail: String(e.message || e) }); }
};
