import { UAParser } from 'ua-parser-js';
import type { DeviceType } from '../types/protocol.js';

const ADJECTIVES = [
  'Amber',
  'Azure',
  'Brisk',
  'Calm',
  'Cedar',
  'Coral',
  'Crisp',
  'Dusk',
  'Echo',
  'Ember',
  'Frost',
  'Glint',
  'Golden',
  'Harbor',
  'Indigo',
  'Ivory',
  'Jade',
  'Lunar',
  'Maple',
  'Misty',
  'Nimble',
  'Noble',
  'Opal',
  'Prism',
  'Quiet',
  'Rapid',
  'River',
  'Saffron',
  'Silver',
  'Solar',
  'Swift',
  'Velvet',
];

const NOUNS = [
  'Albatross',
  'Badger',
  'Beacon',
  'Breeze',
  'Canyon',
  'Comet',
  'Condor',
  'Dolphin',
  'Falcon',
  'Finch',
  'Fox',
  'Gazelle',
  'Glacier',
  'Heron',
  'Horizon',
  'Kestrel',
  'Lantern',
  'Lynx',
  'Meadow',
  'Nebula',
  'Ocelot',
  'Oriole',
  'Otter',
  'Pebble',
  'Pelican',
  'Phoenix',
  'Puffin',
  'Quartz',
  'Raven',
  'Sparrow',
  'Summit',
  'Zephyr',
];

export function generateDisplayName(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  return `${adj} ${noun}`;
}

export interface ParsedDeviceInfo {
  os: string;
  browser: string;
  deviceType: DeviceType;
  deviceName: string;
}

export function parseUserAgent(userAgent: string | undefined): ParsedDeviceInfo {
  if (!userAgent) {
    return {
      os: 'Unknown OS',
      browser: 'Unknown Browser',
      deviceType: 'desktop',
      deviceName: 'Unknown Device',
    };
  }

  const parser = new UAParser(userAgent);
  const result = parser.getResult();

  const os = result.os.name || 'Unknown OS';
  const browser = result.browser.name || 'Browser';
  const rawType = result.device.type;

  let deviceType: DeviceType = 'desktop';
  if (rawType === 'mobile') {
    deviceType = 'mobile';
  } else if (rawType === 'tablet') {
    deviceType = 'tablet';
  }

  const deviceModel = [result.device.vendor, result.device.model]
    .filter(Boolean)
    .join(' ');

  const deviceName = deviceModel || `${os} ${browser}`;

  return {
    os,
    browser,
    deviceType,
    deviceName,
  };
}
