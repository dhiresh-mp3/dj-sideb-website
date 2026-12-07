// DJ console API. Every call needs the PIN.
const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SECRET_KEY;
const H = { apikey: KEY, 'content-type': 'application/json', Prefer: 'return=representation' };
const json = (s, b) => ({ statusCode: s, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });

exports.handler = async (event) => {
  if ((event.headers['x-dj-pin'] || '') !== process.env.DJ_PIN) return json(401, { error: 'wrong pin' });
  try {
    if (event.httpMethod === 'GET') {
      const ev = String(event.queryStringParameters?.event || 'party').toLowerCase();
      if (!/^[a-z0-9-]{1,30}$/.test(ev)) return json(400, { error: 'bad event' });
      const r = await fetch(`${URL_}/rest/v1/requests?event=eq.${ev}&select=*&order=created_at.asc`, { headers: H });
      return json(200, { rows: await r.json() });
    }

    const b = JSON.parse(event.body || '{}');
    if (!/^[0-9a-f-]{36}$/.test(b.id || '')) return json(400, { error: 'bad id' });

    const patch = {}, memory = {};
    if (['pending', 'soon', 'played'].includes(b.status)) patch.status = b.status;
    if ('bpm' in b) {
      patch.bpm = b.bpm ? Math.max(40, Math.min(250, parseInt(b.bpm, 10))) || null : null;
      memory.bpm = patch.bpm;
    }
    if ('genre' in b) {
      patch.genre = String(b.genre || '').slice(0, 30) || null;
      memory.genre = patch.genre;
    }

    const r = await fetch(`${URL_}/rest/v1/requests?id=eq.${b.id}`, { method: 'PATCH', headers: H, body: JSON.stringify(patch) });
    const updated = await r.json();

    // Remember BPM / genre for this song across all events
    if (Object.keys(memory).length && updated[0]) {
      await fetch(`${URL_}/rest/v1/song_memory?on_conflict=track_id`, {
        method: 'POST',
        headers: { ...H, Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ track_id: updated[0].track_id, ...memory, updated_at: new Date().toISOString() })
      });
    }
    return json(200, { ok: r.ok });
  } catch (e) { return json(500, { error: 'server error' }); }
};
