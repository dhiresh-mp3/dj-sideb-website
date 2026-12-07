// Forgiving search over Deezer's public catalog. Nothing is stored.
const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ');

exports.handler = async (event) => {
  const q = (event.queryStringParameters?.q || '').trim().slice(0, 80);
  if (q.length < 2) return json(200, { results: [] });
  const words = norm(q).split(/\s+/).filter(Boolean).slice(0, 5);

  const queries = [words.join(' ')];
  if (words.length >= 2) words.forEach((_, i) => queries.push(words.filter((_, j) => j !== i).join(' ')));

  try {
    const lists = await Promise.all(queries.map(s =>
      fetch('https://api.deezer.com/search?limit=15&q=' + encodeURIComponent(s))
        .then(r => r.json()).then(d => d.data || []).catch(() => [])
    ));
    const seen = new Map();
    lists.forEach((list, qi) => list.forEach((t, rank) => {
      const id = String(t.id);
      if (seen.has(id)) return;
      const hay = norm((t.title_short || t.title) + ' ' + (t.artist?.name || ''));
      const score = words.filter(w => hay.includes(w)).length;
      seen.set(id, {
        id, title: t.title_short || t.title, artist: t.artist?.name || '',
        cover: t.album?.cover_small || '', score, order: qi * 100 + rank
      });
    }));
    const results = [...seen.values()]
      .sort((a, b) => b.score - a.score || a.order - b.order)
      .slice(0, 12)
      .map(({ score, order, ...r }) => r);
    return json(200, { results });
  } catch (e) { return json(502, { error: 'search failed' }); }
};
const json = (s, b) => ({ statusCode: s, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
