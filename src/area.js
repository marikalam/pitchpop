// The general area a family uses the app from, for the owner's lists: from
// the phone's time zone and region setting (never GPS or the internet
// address). "Pacific/Honolulu" + "US" -> "Hawaii · United States".
const ZONES = [
  [/^Pacific\/Honolulu$/, 'Hawaii'],
  [/^America\/(Anchorage|Juneau|Sitka|Nome|Yakutat|Metlakatla)$/, 'Alaska'],
  [/^America\/(Los_Angeles|Vancouver|Tijuana)$/, 'Pacific time'],
  [/^America\/(Denver|Phoenix|Boise|Edmonton|Ciudad_Juarez)$/, 'Mountain time'],
  [/^America\/(Chicago|Winnipeg|Mexico_City|Indiana\/(Knox|Tell_City)|Menominee|North_Dakota\/.*)$/, 'Central time'],
  [/^America\/(New_York|Toronto|Detroit|Indiana\/.*|Kentucky\/.*)$/, 'Eastern time'],
];

function countryName(code) {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code;
  } catch {
    return code;
  }
}

export const isHawaii = (timeZone) => timeZone === 'Pacific/Honolulu';

export function areaName(timeZone, region) {
  if (!timeZone && !region) return null;
  const zone = timeZone && (ZONES.find(([re]) => re.test(timeZone))?.[1] || timeZone.split('/').pop().replace(/_/g, ' '));
  return [zone, region && countryName(region)].filter(Boolean).join(' · ');
}

// This phone's time zone and region setting, to save.
export function phoneArea() {
  let timeZone = null;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    /* unknown */
  }
  const region = (navigator.language || '').split('-')[1] || null;
  return { timeZone: timeZone && timeZone.slice(0, 64), region: region && region.slice(0, 8) };
}
