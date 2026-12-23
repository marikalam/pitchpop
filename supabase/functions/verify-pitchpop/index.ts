// verify-pitchpop: a family bought PitchPop Family in the PitchPop iPhone
// app, straight from Apple (StoreKit 2, no RevenueCat). The app sends the
// purchase as Apple signed it (the JWS); this checks the signature comes
// from Apple (certificate chain up to Apple Root CA - G3), that it's
// PitchPop and one of its plans, and records it in pitchpop_paid for the
// signed-in family account, so every phone signed in to it has the plan.
//
// Which account: the purchase's appAccountToken (set to the account id
// when bought in this version). Purchases made through RevenueCat in
// older versions have none: they go to the account that sends them first,
// and the same purchase can't then be claimed by another account.
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as x509 from 'npm:@peculiar/x509@1.12.3';

const APPLE_ROOT_G3_SHA256 = '63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179';
const BUNDLE = 'com.marikalam.pitchpop';
const PRODUCTS = ['pitchpop_monthly', 'pitchpop_yearly', 'pitchpop_lifetime'];
const LEAF_OID = '1.2.840.113635.100.6.11.1';
const INTERMEDIATE_OID = '1.2.840.113635.100.6.2.1';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function verifiedTransaction(jws: string) {
  const [head, body, sig] = jws.split('.');
  const header = JSON.parse(new TextDecoder().decode(b64url(head)));
  if (header.alg !== 'ES256' || !Array.isArray(header.x5c) || header.x5c.length !== 3) throw new Error('not an App Store signature');
  const [leafDer, midDer, rootDer] = header.x5c.map(b64);
  if (hex(await crypto.subtle.digest('SHA-256', rootDer)) !== APPLE_ROOT_G3_SHA256) throw new Error('not Apple’s root certificate');
  const [leaf, mid, root] = [leafDer, midDer, rootDer].map((d) => new x509.X509Certificate(d));
  if (!leaf.getExtension(LEAF_OID) || !mid.getExtension(INTERMEDIATE_OID)) throw new Error('not App Store certificates');
  if (!(await mid.verify({ publicKey: root.publicKey, signatureOnly: true }))) throw new Error('bad intermediate certificate');
  if (!(await leaf.verify({ publicKey: mid.publicKey, signatureOnly: true }))) throw new Error('bad signing certificate');
  const key = await crypto.subtle.importKey('spki', leaf.publicKey.rawData, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, b64url(sig), new TextEncoder().encode(`${head}.${body}`));
  if (!ok) throw new Error('bad signature');
  return JSON.parse(new TextDecoder().decode(b64url(body)));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: who } = await asUser.auth.getUser();
    if (!who?.user) return reply(401, { error: 'Sign in first' });
    const me = who.user.id.toLowerCase();

    const { jws } = await req.json();
    const t = await verifiedTransaction(String(jws || ''));
    if (t.bundleId !== BUNDLE || !PRODUCTS.includes(t.productId)) return reply(400, { error: 'Not a PitchPop Family purchase' });
    const token = String(t.appAccountToken || '').toLowerCase();
    if (token && token !== me) return reply(403, { error: 'This purchase belongs to another account' });

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const original = String(t.originalTransactionId);
    const { data: claimed } = await admin.from('pitchpop_paid').select('owner_id').eq('original_transaction_id', original).maybeSingle();
    if (claimed && claimed.owner_id.toLowerCase() !== me) return reply(403, { error: 'This purchase belongs to another account' });

    const lifetime = t.productId === 'pitchpop_lifetime';
    const expires = lifetime || !t.expiresDate ? null : new Date(Number(t.expiresDate)).toISOString();
    // Apple's free week: an introductory offer (offerType 1) with nothing paid.
    const trial = !lifetime && Number(t.offerType) === 1 && (t.offerDiscountType === 'FREE_TRIAL' || Number(t.price) === 0);
    const row = {
      owner_id: who.user.id,
      product_id: t.productId,
      original_transaction_id: original,
      lifetime,
      expires_at: expires,
      trial,
      started: t.originalPurchaseDate ? new Date(Number(t.originalPurchaseDate)).toISOString() : null,
      revoked: Boolean(t.revocationDate),
      environment: String(t.environment || ''),
      updated_at: new Date().toISOString(),
    };
    // Never trade a plan that's still on (lifetime, or a later end) for a
    // shorter one.
    const { data: had } = await admin.from('pitchpop_paid').select('lifetime, expires_at, revoked, original_transaction_id').eq('owner_id', who.user.id).maybeSingle();
    const hadBetter =
      had && !had.revoked && had.original_transaction_id !== original && !row.lifetime &&
      (had.lifetime || (had.expires_at && expires && new Date(had.expires_at) > new Date(expires)));
    if (!hadBetter) {
      const { error } = await admin.from('pitchpop_paid').upsert(row);
      if (error) throw error;
    }
    const { data: now } = await admin.from('pitchpop_paid').select('*').eq('owner_id', who.user.id).maybeSingle();
    const active = Boolean(now && !now.revoked && (now.lifetime || (now.expires_at && new Date(now.expires_at) > new Date())));
    return reply(200, { active, lifetime: Boolean(now?.lifetime), expires: now?.expires_at ?? null, trial: Boolean(now?.trial) });
  } catch (err) {
    return reply(400, { error: String((err as Error).message || err) });
  }
});
