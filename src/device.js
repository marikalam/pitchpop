// Which phone and iOS version a family uses (for the owner's lists: shows
// who is on an old phone, and helps with crash reports). The same file in
// PitchPop and MathPop. Never anything that identifies the person.
import { Capacitor } from '@capacitor/core';
import { Device } from '@capacitor/device';

// Apple's model codes ("iPhone16,1") to the names people know.
const IPHONES = {
  '12,1': '11', '12,3': '11 Pro', '12,5': '11 Pro Max', '12,8': 'SE (2nd gen)',
  '13,1': '12 mini', '13,2': '12', '13,3': '12 Pro', '13,4': '12 Pro Max',
  '14,4': '13 mini', '14,5': '13', '14,2': '13 Pro', '14,3': '13 Pro Max', '14,6': 'SE (3rd gen)',
  '14,7': '14', '14,8': '14 Plus', '15,2': '14 Pro', '15,3': '14 Pro Max',
  '15,4': '15', '15,5': '15 Plus', '16,1': '15 Pro', '16,2': '15 Pro Max',
  '17,1': '16 Pro', '17,2': '16 Pro Max', '17,3': '16', '17,4': '16 Plus', '17,5': '16e',
};
export function modelName(code) {
  if (!code) return null;
  const m = /^iPhone(\d+,\d+)$/.exec(code);
  if (m) return IPHONES[m[1]] ? `iPhone ${IPHONES[m[1]]}` : Number(m[1].split(',')[0]) >= 18 ? `iPhone (newest, ${code})` : `iPhone (older, ${code})`;
  if (/^iPad/.test(code)) return `iPad (${code})`;
  return code;
}

// { device: 'iPhone 15 Pro', os: 'iOS 18.7' }, or nulls on the website.
export async function phoneDevice() {
  try {
    if (!Capacitor.isNativePlatform()) {
      const v = /OS (\d+)_(\d+)/.exec(navigator.userAgent || '');
      return { device: null, os: v ? `iOS ${v[1]}.${v[2]}` : null };
    }
    const info = await Device.getInfo();
    return {
      device: (modelName(info.model) || '').slice(0, 40) || null,
      os: info.osVersion ? `${info.operatingSystem === 'ios' ? 'iOS' : info.operatingSystem} ${info.osVersion}`.slice(0, 20) : null,
    };
  } catch {
    return { device: null, os: null };
  }
}
