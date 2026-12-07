# DJ Side.B — Live Song Requests

Guests scan a QR code, search a song, and request it. The DJ sees every request live on a phone, sorted by BPM, and swipes songs off as they are played.

- **Guest page:** `/request?e=<event-code>`
- **DJ console:** `/dj` (PIN protected)
- **Song search + BPM + genre:** Deezer public API (no key needed)
- **Database:** Supabase (free plan)
- **Hosting + backend functions:** Netlify (free plan), deployed from this GitHub repo

- 1. Guest link (put this in the QR code)

https://djsideb.netlify.app/request?e=EVENTCODE

2. Your DJ console

https://djsideb.netlify.app/dj

This link never changes. Open it and type the same EVENTCODE in the box at the top, then press Enter. The console remembers it for next time.

Example for a wedding:

QR link: https://djsideb.netlify.app/request?e=sharma-wedding
Console box: sharma-wedding

---

## How it works

1. Guest opens `/request?e=sharma-wedding`, searches a song, taps **Request**.
2. The `request` function saves it in Supabase. If the song is already in that event, it adds a vote (×2, ×3…) instead of a duplicate.
3. The guest sees: **"You are #X in the queue"**, where X = songs still waiting + 10. (The +10 buys the DJ time to line up the song.)
4. The DJ console polls every 3 seconds and shows the list.
5. BPM and genre you correct on the console are saved in a `song_memory` table and reused at **every future event**.

---

## Files

| File | What it does |
|---|---|
| `index.html` | Main DJ Side.B website |
| `request.html` | Guest request page |
| `dj.html` | DJ console |
| `netlify/search.js` | Song search (forgiving, merges several Deezer lookups) |
| `netlify/request.js` | Saves a request, returns queue number |
| `netlify/dj.js` | DJ actions (list, mark played, later, edit BPM/genre). Needs PIN |
| `netlify.toml` | Tells Netlify the functions live in `netlify/` |

---

## One-time setup (already done)

### 1. Supabase
Create a project, then run each block in **SQL Editor → New query (+ tab)**.

```sql
create table requests (
  id uuid primary key default gen_random_uuid(),
  event text not null,
  track_id text not null,
  title text not null,
  artist text not null,
  cover text,
  bpm int,
  genre text,
  votes int not null default 1,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  unique (event, track_id)
);
alter table requests enable row level security;
grant usage on schema public to service_role;
grant all on table public.requests to service_role;
```

```sql
create table if not exists public.song_memory (
  track_id text primary key,
  bpm int,
  genre text,
  updated_at timestamptz not null default now()
);
alter table public.song_memory enable row level security;
grant all on table public.song_memory to service_role;
```

### 2. Netlify environment variables
**Site configuration → Environment variables** (tick "Contains secret values", same value for all deploy contexts):

| Key | Value |
|---|---|
| `SUPABASE_URL` | Your Supabase project URL |
| `SUPABASE_SECRET_KEY` | The `sb_secret_...` key (never the publishable key) |
| `DJ_PIN` | Your DJ console PIN |

Never paste the secret key or PIN into code, chat or GitHub.

### 3. Deploy
Push to `main`. Netlify rebuilds in about a minute.

---

## Before every event (checklist)

1. **Pick an event code.** Lowercase letters, numbers and dashes only, e.g. `sharma-wedding`. Use a new code every gig so the queue starts empty.
2. **Make the guest link:** `https://djsideb.netlify.app/request?e=sharma-wedding`
3. **Make the QR code** for that link (any free QR generator, choose URL). Print it or show it on a screen.
4. **Scan it yourself** and request one song to confirm it works.
5. **Open the DJ console** on your phone: `https://djsideb.netlify.app/dj`. Enter the PIN and type the same event code in the box (press Enter).
6. **Delete your test request** (see "Clearing an event" below) or just mark it as played.
7. **Wake Supabase if needed.** Free projects pause after 7 days of no activity. If requests fail, open the Supabase dashboard and click **Restore project**. Do this the day before, not at the venue.
8. **Add `/dj` to your phone home screen** (Chrome menu → Add to Home screen).

---

## During the event

| Action | How |
|---|---|
| See the queue | **Queue** tab |
| Sort | Buttons: **Order** (first requested), **Votes**, **BPM ▲**, **BPM ▼** |
| Filter by genre | Chips under the sort buttons |
| Mark as played | **Swipe right** on a song |
| Play it later (BPM not matching) | **Long-press** the song, choose **Later** |
| Bring a Later song back | **Later** tab, long-press, **Back to queue** |
| Fix a missing BPM | Tap the BPM number (shows `?` when unknown), type it |
| Fix a genre | Tap the genre tag |
| See what's been played | **History** tab (long-press or swipe right to undo) |

The `#` number on each card is the request order for that event. It never changes, even when you sort by BPM. The number the guest sees is different (waiting songs + 10 at the moment they asked).

---

## After the event

You don't need to delete anything. A new event code gives a fresh, empty queue, and your saved BPMs stay.

### Clearing an event
Supabase → **SQL Editor** → new tab:

```sql
delete from requests where event = 'sharma-wedding';
```

### Viewing or fixing saved BPMs
Supabase → **Table Editor → song_memory**. Edit or delete any row.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Guest sees "Could not send" | Supabase may be paused. Restore it. Then open `https://djsideb.netlify.app/.netlify/functions/request`. You should see `"status":200` |
| Same page shows `permission denied` | Re-run the `grant` lines from the SQL above |
| DJ console says "Nothing here yet" | Event code in the box doesn't match the QR code link. Fix it and press Enter |
| Wrong PIN loop | Check `DJ_PIN` in Netlify variables. Redeploy after changing it |
| Search finds nothing | Try fewer words. Search is forgiving but not magic |
| BPM shows `?` | Deezer has no BPM for that song. Tap it and type once. It is remembered forever |
| Changes to code not showing | Check Netlify **Deploys** shows Published, then hard refresh |

---

## Limits to know (free plans)

- Netlify free plan is credit-based with a **hard limit**. If credits run out, **the whole site pauses, including the main website**. Check **Usage & billing** before big events.
- Every production deploy costs credits, so avoid many small commits right before a gig.
- The DJ console asks the server every 3 seconds. That is the biggest user of free-tier allowance. Close the console when the event ends.
- Supabase free: 500 MB database, 5 GB bandwidth/month, pauses after 7 days idle.
- Deezer limits how fast one server can call it. A huge crowd searching at the exact same second can make some searches fail. A retry a moment later works.
- Anyone with the link can request, and there is no per-person limit. Use a new event code if someone floods it.
