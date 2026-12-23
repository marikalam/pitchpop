// PitchPop's Sheet Music scan: a photo of a page of sheet music in, its
// notes out. Claude reads the page (image input, a forced tool call for
// the result); the app saves the notes and plays them at any speed.
// The owner's account only (checked here from the session token), a few
// scans a day, to keep the cost in check. Needs the ANTHROPIC_API_KEY secret (Supabase:
// Edge Functions > Secrets).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const MODEL = 'claude-sonnet-5-5';
const SCANS_A_DAY = 25;
const MAX_IMAGE_CHARS = 7_000_000; // base64 (~5 MB of JPEG)

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const TOOL = {
  name: 'record_music',
  description: 'Record every note on this page of sheet music.',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'The piece title printed on the page, or a short description if none.' },
      composer: { type: 'string', description: 'Composer if printed, else empty.' },
      bpm: {
        type: 'number',
        description: 'Quarter notes per minute: the metronome mark if printed, else a typical tempo for the tempo word (Andante ~ 80, Allegro ~ 120), else 90.',
      },
      time_signature: { type: 'string', description: 'e.g. "4/4", "3/4", "6/8". The first one on the page.' },
      key_signature: { type: 'string', description: 'e.g. "G major (1 sharp)".' },
      events: {
        type: 'array',
        description:
          'One string per note or chord, in time order, both staves: "measure|beat|duration|hand|notes". measure: measure number counting from 1 on this page (a pickup bar is 0). beat: where it starts in that measure, in quarter notes from the start of the measure (0 = downbeat; 1.5 = the "and" of beat 2). duration: in quarter notes (eighth = 0.5, dotted half = 3, triplet eighth = 0.3333). hand: R for the treble/upper staff, L for the bass/lower staff. notes: space-separated scientific pitch names with the key signature and any accidentals already applied, e.g. "C4", "F#5", "Bb3", "C4 E4 G4" for a chord (middle C = C4). Leave out rests. A tied note is one event with the combined duration.',
        items: { type: 'string' },
      },
      measures: {
        type: 'array',
        description:
          'Where each measure is on the photo, one string per measure: "measure|left|top|right|bottom", as fractions of the photo width and height times 1000 (0 = left/top edge, 1000 = right/bottom edge). The box covers that measure on both staves of its system, from the barline before it to the barline after it.',
        items: { type: 'string' },
      },
      unsure: { type: 'string', description: 'Anything hard to read (smudged, cut off), in a few words, else empty.' },
    },
    required: ['title', 'bpm', 'time_signature', 'events'],
  },
};

const PROMPT = `This is a photo of a page of sheet music (often a children's piano piece). Read every note carefully, measure by measure, both hands, and record them with the record_music tool.
- Work through the systems top to bottom, and within each system measure by measure; count measures across the whole page (the first full measure is 1).
- Apply the key signature to every note, and accidentals for the rest of their measure.
- Each staff keeps its clef unless it changes (a bass clef staff can switch to treble).
- Octave marks change the pitch you record: notes under an "8va" line (printed above the staff) sound one octave higher than written, and under an "8va" or "8vb" line printed below the staff they sound one octave lower; "15ma" is two octaves higher, "15mb" two lower. The mark lasts to the end of its dashed line or to "loco". "both hands 8va" (or "8va" written between the staves for both hands) moves both staves. Record the pitches as they sound, with the octave already applied.
- Ignore fingering numbers, dynamics, lyrics and pedal marks. Play repeats as written once (do not expand them).
- If the photo is not sheet music, return an empty events list and say so in unsure.`;

type Ev = { m: number; b: number; d: number; h: 'R' | 'L'; n: string[] };

function parseEvents(raw: unknown): Ev[] {
  if (!Array.isArray(raw)) return [];
  const out: Ev[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const [m, b, d, h, notes] = item.split('|').map((s) => s.trim());
    const ev = {
      m: Number(m),
      b: Number(b),
      d: Number(d),
      h: (h === 'L' ? 'L' : 'R') as 'R' | 'L',
      n: (notes || '').split(/\s+/).filter((x) => /^[A-G](#{1,2}|b{1,2}|♯|♭|n)?-?\d$/.test(x)).map((x) => x.replace('♯', '#').replace('♭', 'b').replace('n', '')),
    };
    if (Number.isFinite(ev.m) && Number.isFinite(ev.b) && ev.d > 0 && ev.d <= 16 && ev.n.length) out.push(ev);
  }
  return out;
}

type Box = { m: number; x0: number; y0: number; x1: number; y1: number };

function parseMeasures(raw: unknown): Box[] {
  if (!Array.isArray(raw)) return [];
  const clamp = (v: number) => Math.min(1, Math.max(0, v / 1000));
  const out: Box[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const [m, x0, y0, x1, y1] = item.split('|').map((v) => Number(v.trim()));
    if ([m, x0, y0, x1, y1].every(Number.isFinite) && x1 > x0 && y1 > y0) out.push({ m, x0: clamp(x0), y0: clamp(y0), x1: clamp(x1), y1: clamp(y1) });
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const admin = createClient(url, service);
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: userData } = await admin.auth.getUser(token);
  const user = userData?.user;
  if (!user) return json({ error: 'signin' }, 401);
  // The owner's account only (the accounts allowed to see PitchPop's
  // stats): nobody else's scans run up the bill.
  const { data: owner } = await admin.from('pitchpop_stat_viewers').select('user_id').eq('user_id', user.id).maybeSingle();
  if (!owner) return json({ error: 'owner_only' }, 403);

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) return json({ error: 'not_configured' }, 503);

  let body: { image?: string; mediaType?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const image = (body.image || '').replace(/^data:[^,]+,/, '');
  const mediaType = ['image/jpeg', 'image/png', 'image/webp'].includes(body.mediaType || '') ? body.mediaType! : 'image/jpeg';
  if (!image || image.length > MAX_IMAGE_CHARS) return json({ error: 'image' }, 400);

  // A few scans a day per family.
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin
    .from('pitchpop_sheet_scans')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', user.id)
    .gte('at', since);
  if ((count ?? 0) >= SCANS_A_DAY) return json({ error: 'limit', limit: SCANS_A_DAY }, 429);
  const { data: logRow } = await admin.from('pitchpop_sheet_scans').insert({ owner_id: user.id }).select('id').single();

  let res: Response;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 16000,
        tools: [TOOL],
        tool_choice: { type: 'tool', name: TOOL.name },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: mediaType, data: image } },
              { type: 'text', text: PROMPT },
            ],
          },
        ],
      }),
    });
  } catch (err) {
    console.error('anthropic fetch', err);
    return json({ error: 'reader' }, 502);
  }
  if (!res.ok) {
    console.error('anthropic', res.status, (await res.text()).slice(0, 500));
    return json({ error: 'reader', status: res.status }, 502);
  }
  const out = await res.json();
  const call = (out.content || []).find((c: { type: string }) => c.type === 'tool_use');
  const input = call?.input || {};
  const events = parseEvents(input.events);
  if (logRow?.id) await admin.from('pitchpop_sheet_scans').update({ ok: events.length > 0 }).eq('id', logRow.id);

  return json({
    title: String(input.title || 'Untitled').slice(0, 120),
    composer: String(input.composer || '').slice(0, 120),
    bpm: Math.min(240, Math.max(30, Number(input.bpm) || 90)),
    timeSignature: /^\d{1,2}\/\d{1,2}$/.test(input.time_signature || '') ? input.time_signature : '4/4',
    keySignature: String(input.key_signature || '').slice(0, 60),
    unsure: String(input.unsure || '').slice(0, 300),
    events,
    measures: parseMeasures(input.measures),
  });
});
