// Searches Deezer's public catalog. Nothing is stored.
exports.handler = async (event) => {
  const q = (event.queryStringParameters?.q || '').trim().slice(0, 80);
  if (q.length < 2) return json(200, { results: [] });
  try {
    const r = await fetch('https://api.deezer.com/search?limit=12&q=' + encodeURIComponent(q));
    const d = await r.json();
    const results = (d.data || []).map(t => ({
      id: String(t.id), title: t.title_short || t.title,
      artist: t.artist?.name || '', cover: t.album?.cover_small || ''
    }));
    return json(200, { results });
  } catch (e) { return json(502, { error: 'search failed' }); }
};
const json = (s, b) => ({ statusCode: s, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
