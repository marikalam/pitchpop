// Sends a PitchPop build to App Store review through the App Store
// Connect API: makes (or reuses) the App Store version, attaches the
// build, sets "What's New" and submits it. Run by appstore.yml.
//
// Env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH (the .p8), VERSION (1.1),
// BUILD (a build number, or empty for the newest one of that version),
// WHATS_NEW, RELEASE (AFTER_APPROVAL or MANUAL).
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const BUNDLE_ID = 'com.marikalam.pitchpop';
const API = 'https://api.appstoreconnect.apple.com';
const { ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH, VERSION, BUILD, WHATS_NEW, RELEASE, SCREENSHOTS } = process.env;

const b64url = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');

function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' });
  const body = b64url({ iss: ASC_ISSUER_ID, iat: now, exp: now + 15 * 60, aud: 'appstoreconnect-v1' });
  const key = createPrivateKey(readFileSync(ASC_KEY_PATH, 'utf8'));
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${head}.${body}.${sig}`;
}

async function api(method, path, data) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: data ? JSON.stringify({ data }) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}\n${text}`);
  return text ? JSON.parse(text) : {};
}

const app = (await api('GET', `/v1/apps?filter[bundleId]=${BUNDLE_ID}`)).data[0];
if (!app) throw new Error(`No app with bundle ID ${BUNDLE_ID}`);
console.log(`App: ${app.attributes.name} (${app.id})`);

// The build: the one asked for, or the newest processed one of this version.
const builds = (
  await api(
    'GET',
    `/v1/builds?filter[app]=${app.id}&filter[preReleaseVersion.version]=${VERSION}` +
      (BUILD ? `&filter[version]=${BUILD}` : '') +
      '&filter[processingState]=VALID&sort=-uploadedDate&limit=1',
  )
).data;
const build = builds[0];
if (!build) throw new Error(`No processed build ${BUILD || ''} of version ${VERSION} yet`);
console.log(`Build: ${build.attributes.version}`);
if (build.attributes.usesNonExemptEncryption == null) {
  await api('PATCH', `/v1/builds/${build.id}`, { type: 'builds', id: build.id, attributes: { usesNonExemptEncryption: false } });
}

// The App Store version (made the first time).
let version = (
  await api('GET', `/v1/apps/${app.id}/appStoreVersions?filter[versionString]=${VERSION}&filter[platform]=IOS`)
).data[0];
if (!version) {
  version = (
    await api('POST', '/v1/appStoreVersions', {
      type: 'appStoreVersions',
      attributes: { platform: 'IOS', versionString: VERSION, releaseType: RELEASE },
      relationships: { app: { data: { type: 'apps', id: app.id } } },
    })
  ).data;
  console.log(`Made App Store version ${VERSION}`);
} else {
  const state = version.attributes.appStoreState;
  console.log(`App Store version ${VERSION} is ${state}`);
  if (['PENDING_DEVELOPER_RELEASE', 'PENDING_APPLE_RELEASE', 'PROCESSING_FOR_APP_STORE', 'READY_FOR_SALE'].includes(state)) {
    throw new Error(`Version ${VERSION} is already approved (${state}): make a new version for this build`);
  }
  // Already waiting for (or in) review with an older build: take it back
  // out of review so the newer build can go in instead.
  if (['WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(state)) {
    const waiting = (await api('GET', `/v1/reviewSubmissions?filter[app]=${app.id}&filter[platform]=IOS&limit=20`)).data.filter(
      (sub) => ['WAITING_FOR_REVIEW', 'IN_REVIEW', 'UNRESOLVED_ISSUES'].includes(sub.attributes.state),
    );
    for (const sub of waiting) {
      await api('PATCH', `/v1/reviewSubmissions/${sub.id}`, { type: 'reviewSubmissions', id: sub.id, attributes: { canceled: true } });
      console.log(`Took the waiting submission out of review`);
    }
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 15000));
      const now = (await api('GET', `/v1/appStoreVersions/${version.id}`)).data.attributes.appStoreState;
      if (!['WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(now)) {
        console.log(`Version ${VERSION} is now ${now}`);
        break;
      }
    }
  }
  await api('PATCH', `/v1/appStoreVersions/${version.id}`, {
    type: 'appStoreVersions',
    id: version.id,
    attributes: { releaseType: RELEASE },
  });
}

await api('PATCH', `/v1/appStoreVersions/${version.id}/relationships/build`, { type: 'builds', id: build.id });

// The copyright line on the App Store page.
const COPYRIGHT = `© ${new Date().getFullYear()} Marika Lam`;
await api('PATCH', `/v1/appStoreVersions/${version.id}`, { type: 'appStoreVersions', id: version.id, attributes: { copyright: COPYRIGHT } });
console.log(`Copyright: ${COPYRIGHT}`);

const TERMS_LINES =
  'Terms of Use: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/\n' +
  'Privacy Policy: https://marikalam.github.io/apps/pitchpop/privacy.html';
const locs = (await api('GET', `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations`)).data;
for (const loc of locs) {
  await api('PATCH', `/v1/appStoreVersionLocalizations/${loc.id}`, {
    type: 'appStoreVersionLocalizations',
    id: loc.id,
    attributes: { whatsNew: WHATS_NEW },
  });
  console.log(`What's New set (${loc.attributes.locale})`);
  // Apple wants the Terms of Use (EULA) linked in the description of an
  // app with subscriptions: added at the end when it isn't there.
  const description = loc.attributes.description || '';
  if (description && !/stdeula/i.test(description)) {
    await api('PATCH', `/v1/appStoreVersionLocalizations/${loc.id}`, {
      type: 'appStoreVersionLocalizations',
      id: loc.id,
      attributes: { description: `${description.trimEnd()}\n\n${TERMS_LINES}` },
    });
    console.log(`Terms of Use link added to the description (${loc.attributes.locale})`);
  }
}

// The App Store screenshots, when asked for (SCREENSHOTS=yes): the ones in
// appstore/screenshots replace what's there, for each iPhone size.
if (SCREENSHOTS === 'yes') {
  const DIRS = { APP_IPHONE_67: '6.9-inch', APP_IPHONE_65: '6.5-inch', APP_IPAD_PRO_3GEN_129: '13-inch-ipad' };
  for (const loc of locs) {
    const sets = (await api('GET', `/v1/appStoreVersionLocalizations/${loc.id}/appScreenshotSets?limit=50`)).data;
    for (const [type, dir] of Object.entries(DIRS)) {
      let set = sets.find((x) => x.attributes.screenshotDisplayType === type);
      if (!set) {
        set = (
          await api('POST', '/v1/appScreenshotSets', {
            type: 'appScreenshotSets',
            attributes: { screenshotDisplayType: type },
            relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: loc.id } } },
          })
        ).data;
      }
      for (const old of (await api('GET', `/v1/appScreenshotSets/${set.id}/appScreenshots?limit=50`)).data) {
        await api('DELETE', `/v1/appScreenshots/${old.id}`);
      }
      const folder = new URL(`../../appstore/screenshots/${dir}/`, import.meta.url);
      const files = readdirSync(folder).filter((f) => f.endsWith('.png')).sort();
      for (const file of files) {
        const bytes = readFileSync(new URL(file, folder));
        const shot = (
          await api('POST', '/v1/appScreenshots', {
            type: 'appScreenshots',
            attributes: { fileName: file, fileSize: bytes.length },
            relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: set.id } } },
          })
        ).data;
        for (const op of shot.attributes.uploadOperations) {
          const headers = Object.fromEntries((op.requestHeaders || []).map((h) => [h.name, h.value]));
          const res = await fetch(op.url, { method: op.method, headers, body: bytes.subarray(op.offset, op.offset + op.length) });
          if (!res.ok) throw new Error(`Screenshot upload ${file} -> ${res.status}`);
        }
        await api('PATCH', `/v1/appScreenshots/${shot.id}`, {
          type: 'appScreenshots',
          id: shot.id,
          attributes: { uploaded: true, sourceFileChecksum: createHash('md5').update(bytes).digest('hex') },
        });
      }
      console.log(`Screenshots (${loc.attributes.locale}, ${dir}): ${files.length} uploaded`);
    }
  }
  // The App Preview video (appstore/previews/iphone.mp4, 886x1920, up to
  // 30 seconds), for the big iPhones; the poster frame is Melo's Island.
  // Optional: if it doesn't go up, the screenshots still do.
  const video = new URL('../../appstore/previews/iphone.mp4', import.meta.url);
  if (existsSync(video)) {
    const bytes = readFileSync(video);
    for (const loc of locs) {
      for (const type of ['IPHONE_67', 'IPHONE_65']) {
        try {
          const sets = (await api('GET', `/v1/appStoreVersionLocalizations/${loc.id}/appPreviewSets?limit=50`)).data;
          let set = sets.find((x) => x.attributes.previewType === type);
          if (!set) {
            set = (
              await api('POST', '/v1/appPreviewSets', {
                type: 'appPreviewSets',
                attributes: { previewType: type },
                relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: loc.id } } },
              })
            ).data;
          }
          for (const old of (await api('GET', `/v1/appPreviewSets/${set.id}/appPreviews?limit=10`)).data) {
            await api('DELETE', `/v1/appPreviews/${old.id}`);
          }
          const preview = (
            await api('POST', '/v1/appPreviews', {
              type: 'appPreviews',
              attributes: { fileName: 'iphone.mp4', fileSize: bytes.length, mimeType: 'video/mp4' },
              relationships: { appPreviewSet: { data: { type: 'appPreviewSets', id: set.id } } },
            })
          ).data;
          for (const op of preview.attributes.uploadOperations) {
            const headers = Object.fromEntries((op.requestHeaders || []).map((h) => [h.name, h.value]));
            const res = await fetch(op.url, { method: op.method, headers, body: bytes.subarray(op.offset, op.offset + op.length) });
            if (!res.ok) throw new Error(`upload -> ${res.status}`);
          }
          await api('PATCH', `/v1/appPreviews/${preview.id}`, {
            type: 'appPreviews',
            id: preview.id,
            attributes: { uploaded: true, sourceFileChecksum: createHash('md5').update(bytes).digest('hex'), previewFrameTimeCode: '00:00:02:00' },
          });
          console.log(`App Preview (${loc.attributes.locale}, ${type}) uploaded`);
        } catch (err) {
          console.log(`App Preview (${loc.attributes.locale}, ${type}) not uploaded: ${String(err).split('\n')[0]}`);
        }
      }
    }
  }
  // Apple checks each upload before the version can be submitted (a video
  // takes longer).
  await new Promise((r) => setTimeout(r, existsSync(video) ? 90000 : 30000));
}

// App Review notes: how to find PitchPop Family (the in-app purchases).
// Added to the notes already there (once), and old lines saying there are
// no purchases are corrected. The demo account stays as it is.
const PURCHASES_NOTE = `PitchPop Family (in-app purchases): a monthly or yearly subscription (each with a free week) or a one-time Lifetime purchase, through Apple. To see them: open the menu (top left) -> PitchPop Family -> See plans; a grown-up check (a simple question) comes first. Families who used PitchPop before purchases were added keep everything free, so with an older account (like the demo account) that screen says everything is free, and the plans are still there under "See plans" for anyone who wants to support PitchPop. With a new account, opening NoteSpeller or adding a 4th color also shows the plans.`;
// Payments off in this build (src/plan.js: PAID_SINCE = null): the notes
// say PitchPop is free, with no purchases to review.
const FREE = /export const PAID_SINCE = null/.test(readFileSync(new URL('../../src/plan.js', import.meta.url), 'utf8'));
const FREE_NOTE = 'PitchPop is completely free in this version: there are no in-app purchases to review, and nothing is locked.';
function withPurchasesNote(notes = '') {
  if (FREE) {
    const kept = notes
      .replace('There are no ads, analytics, tracking or AI services; purchases go through Apple.', 'There are no ads, analytics, tracking, payments or AI services.')
      .split(/\n\s*\n/)
      .filter((p) => !p.startsWith('PitchPop Family (in-app purchases)') && !p.startsWith(FREE_NOTE));
    return [...kept, FREE_NOTE].join('\n\n').trim().slice(0, 4000);
  }
  let text = notes
    .replace(/PitchPop has no\s+user-generated content shared with other users and no paid content or\s+in-app purchases\./, 'PitchPop has no user-generated content shared with other users.')
    .replace(/There are no ads, analytics, tracking, payments\s+or AI services\./, 'There are no ads, analytics, tracking or AI services; purchases go through Apple.');
  if (!text.includes('PitchPop Family')) text = `${text.trim()}\n\n${PURCHASES_NOTE}`.trim();
  return text.slice(0, 4000);
}
const detail = (await api('GET', `/v1/appStoreVersions/${version.id}/appStoreReviewDetail`).catch(() => ({}))).data;
if (detail) {
  const notes = withPurchasesNote(detail.attributes.notes || '');
  if (notes !== detail.attributes.notes) {
    await api('PATCH', `/v1/appStoreReviewDetails/${detail.id}`, { type: 'appStoreReviewDetails', id: detail.id, attributes: { notes } });
    console.log(FREE ? 'App Review notes: say PitchPop is free (no purchases)' : 'App Review notes: PitchPop Family added');
  } else console.log(FREE ? 'App Review notes: already say PitchPop is free' : 'App Review notes: already mention PitchPop Family');
} else {
  // A new version: the review details (contact, demo account, notes) of
  // the last version, copied over (never printed).
  const others = (await api('GET', `/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`)).data.filter((v) => v.id !== version.id);
  let copied = false;
  for (const other of others) {
    const prev = (await api('GET', `/v1/appStoreVersions/${other.id}/appStoreReviewDetail`).catch(() => ({}))).data;
    if (!prev) continue;
    const keep = ['contactFirstName', 'contactLastName', 'contactPhone', 'contactEmail', 'demoAccountName', 'demoAccountPassword', 'demoAccountRequired'];
    const attributes = Object.fromEntries(keep.filter((k) => prev.attributes[k] != null).map((k) => [k, prev.attributes[k]]));
    attributes.notes = withPurchasesNote(prev.attributes.notes || '');
    await api('POST', '/v1/appStoreReviewDetails', {
      type: 'appStoreReviewDetails',
      attributes,
      relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: version.id } } },
    });
    console.log(`App Review details copied from version ${other.attributes.versionString}, with PitchPop Family in the notes`);
    copied = true;
    break;
  }
  if (!copied) console.log('App Review notes: none to copy - add them in App Store Connect');
}

// SUBMIT=no: ready, but not sent. The first in-app purchases can only go
// to review with a version from the App Store Connect website: on the
// version page, In-App Purchases and Subscriptions -> pick them, then
// Add for Review -> Submit for Review.
if (process.env.SUBMIT === 'no') {
  console.log(`Version ${VERSION} is ready with build ${build.attributes.version} - not sent (SUBMIT=no).`);
  process.exit(0);
}

// A submission Apple sent back (Unresolved Issues) that still holds this
// version and its plans: fixed above, so it's simply sent again.
const sentBack = (
  await api('GET', `/v1/reviewSubmissions?filter[app]=${app.id}&filter[platform]=IOS&filter[state]=UNRESOLVED_ISSUES`)
).data[0];
if (sentBack) {
  await api('PATCH', `/v1/reviewSubmissions/${sentBack.id}`, { type: 'reviewSubmissions', id: sentBack.id, attributes: { submitted: true } });
  console.log(`Sent the submission Apple sent back again, with version ${VERSION} (build ${build.attributes.version}).`);
  process.exit(0);
}

// Submit: reuse a submission that hasn't been sent yet, or start one.
let submission = (
  await api('GET', `/v1/reviewSubmissions?filter[app]=${app.id}&filter[platform]=IOS&filter[state]=READY_FOR_REVIEW`)
).data[0];
if (!submission) {
  submission = (
    await api('POST', '/v1/reviewSubmissions', {
      type: 'reviewSubmissions',
      attributes: { platform: 'IOS' },
      relationships: { app: { data: { type: 'apps', id: app.id } } },
    })
  ).data;
}
// Adds the version to the submission. Apple refuses (409) while it's
// still checking new screenshots, so that's tried again for a few
// minutes; a 409 because it's already in from an earlier try is fine.
const hasItems = async () =>
  (await api('GET', `/v1/reviewSubmissions/${submission.id}/items`)).data.length > 0;
for (let attempt = 1; ; attempt++) {
  try {
    await api('POST', '/v1/reviewSubmissionItems', {
      type: 'reviewSubmissionItems',
      relationships: {
        reviewSubmission: { data: { type: 'reviewSubmissions', id: submission.id } },
        appStoreVersion: { data: { type: 'appStoreVersions', id: version.id } },
      },
    });
    break;
  } catch (err) {
    if (!String(err).includes('409')) throw err;
    if (await hasItems()) break;
    if (attempt >= 10) throw err;
    console.log(`Not ready to submit yet (try ${attempt}):\n${err.message}`);
    await new Promise((r) => setTimeout(r, 30000));
  }
}
// PitchPop Family's plans that Apple hasn't had yet (READY_TO_SUBMIT).
// The first time, Apple only takes them while this version is in the
// review submission (as MathPop does), so they're added here, after the
// version and before sending. If Apple won't take one, nothing is sent:
// the version waits in App Store Connect.
const plans = [];
for (const group of (await api('GET', `/v1/apps/${app.id}/subscriptionGroups?limit=50`)).data) {
  for (const sub of (await api('GET', `/v1/subscriptionGroups/${group.id}/subscriptions?limit=50`)).data) {
    plans.push({ kind: 'subscription', id: sub.id, productId: sub.attributes.productId, state: sub.attributes.state });
  }
}
for (const iap of (await api('GET', `/v1/apps/${app.id}/inAppPurchasesV2?limit=50`)).data) {
  plans.push({ kind: 'inAppPurchase', id: iap.id, productId: iap.attributes.productId, state: iap.attributes.state });
}
for (const plan of plans) {
  if (plan.state !== 'READY_TO_SUBMIT') {
    console.log(`${plan.productId}: ${plan.state}`);
    continue;
  }
  try {
    if (plan.kind === 'subscription') {
      await api('POST', '/v1/subscriptionSubmissions', {
        type: 'subscriptionSubmissions',
        relationships: { subscription: { data: { type: 'subscriptions', id: plan.id } } },
      });
    } else {
      await api('POST', '/v1/inAppPurchaseSubmissions', {
        type: 'inAppPurchaseSubmissions',
        relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id: plan.id } } },
      });
    }
    console.log(`${plan.productId}: sent for review with this version`);
  } catch (err) {
    console.log(`${plan.productId} could not be added: ${String(err).slice(0, 800)}`);
    console.log(`Not sent. Version ${VERSION} waits in App Store Connect.`);
    process.exit(1);
  }
}

await api('PATCH', `/v1/reviewSubmissions/${submission.id}`, {
  type: 'reviewSubmissions',
  id: submission.id,
  attributes: { submitted: true },
});
console.log(`Submitted version ${VERSION} (build ${build.attributes.version}) for review.`);
