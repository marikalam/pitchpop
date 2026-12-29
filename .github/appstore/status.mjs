// Where PitchPop stands on the App Store: each version's state, the review
// submissions and what's in them, and PitchPop Family's plans. Run by
// appstore-status.yml; changes nothing.
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const BUNDLE_ID = 'com.marikalam.pitchpop';
const API = 'https://api.appstoreconnect.apple.com';
const { ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH } = process.env;
const b64url = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' });
  const body = b64url({ iss: ASC_ISSUER_ID, iat: now, exp: now + 15 * 60, aud: 'appstoreconnect-v1' });
  const key = createPrivateKey(readFileSync(ASC_KEY_PATH, 'utf8'));
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${head}.${body}.${sig}`;
}
async function get(path) {
  const res = await fetch(API + path, { headers: { Authorization: `Bearer ${token()}` } });
  const text = await res.text();
  if (!res.ok) throw new Error(`GET ${path} -> ${res.status}\n${text}`);
  return JSON.parse(text);
}

const app = (await get(`/v1/apps?filter[bundleId]=${BUNDLE_ID}`)).data[0];
console.log(`App: ${app.attributes.name}`);
for (const v of (await get(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=4`)).data) {
  console.log(`Version ${v.attributes.versionString}: ${v.attributes.appStoreState}`);
}
const v116 = (await get(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=1`)).data[0];
for (const loc of (await get(`/v1/appStoreVersions/${v116.id}/appStoreVersionLocalizations?limit=20`)).data) {
  const d = loc.attributes.description || '';
  console.log(`Description ${loc.attributes.locale} (version ${v116.attributes.versionString}): Terms of Use link ${/stdeula|terms of use/i.test(d) ? 'there' : 'MISSING'}`);
}
for (const s of (await get(`/v1/reviewSubmissions?filter[app]=${app.id}&filter[platform]=IOS&limit=5`)).data) {
  const items = (await get(`/v1/reviewSubmissions/${s.id}/items?limit=20`)).data;
  const kinds = items.map((i) => Object.keys(i.relationships || {}).find((k) => i.relationships[k]?.data) || '?');
  console.log(`Submission ${s.attributes.state} (${s.attributes.submittedDate || 'not sent'}): ${items.length} items [${kinds.join(', ')}] ${items.map((i) => i.attributes.state).join(', ')}`);
}
for (const group of (await get(`/v1/apps/${app.id}/subscriptionGroups?limit=10`)).data) {
  for (const sub of (await get(`/v1/subscriptionGroups/${group.id}/subscriptions?limit=10`)).data) {
    console.log(`${sub.attributes.productId}: ${sub.attributes.state}`);
  }
}
for (const iap of (await get(`/v1/apps/${app.id}/inAppPurchasesV2?limit=10`)).data) {
  console.log(`${iap.attributes.productId}: ${iap.attributes.state}`);
}
