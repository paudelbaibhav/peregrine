// Where the sun is in the sky for a real place, date and clock time (NOAA's solar position formulas,
// good to a small fraction of a degree). No Three.js here, so the tests and the game share it.
// Later, a day-night cycle only has to move `hour`.

// The game's place: Bhaktapur, in the Kathmandu valley. Clock time is Nepal time (UTC+5:45).
export const PLACE = { name: 'Bhaktapur, Nepal', lat: 27.672, lon: 85.428, tz: 5.75 };

// The time of day the first map is lit at (chosen by a sweep of times, see LIGHT_NOTES.md).
export const TIME = { year: 2026, month: 11, day: 20, hour: 14.25 }; // 2:15 PM: sun 31° up in the south-west

const RAD = Math.PI / 180;

// -> { elevation, azimuth } in degrees. Azimuth is the compass bearing: 0 north, 90 east, 180 south, 270 west.
export function sunPosition(place = PLACE, t = TIME) {
  let Y = t.year, M = t.month;
  if (M <= 2) { Y -= 1; M += 12; }
  const A = Math.floor(Y / 100), B = 2 - A + Math.floor(A / 4);
  const jd0 = Math.floor(365.25 * (Y + 4716)) + Math.floor(30.6001 * (M + 1)) + t.day + B - 1524.5; // midnight UT
  const ut = t.hour - place.tz;                                   // hours after midnight UT
  const T = (jd0 + ut / 24 - 2451545) / 36525;                   // Julian centuries since J2000
  const L0 = ((280.46646 + T * (36000.76983 + 0.0003032 * T)) % 360 + 360) % 360; // mean longitude
  const Ma = 357.52911 + T * (35999.05029 - 0.0001537 * T);       // mean anomaly
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);   // orbit eccentricity
  const C = Math.sin(Ma * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T))
    + Math.sin(2 * Ma * RAD) * (0.019993 - 0.000101 * T) + Math.sin(3 * Ma * RAD) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * RAD); // apparent longitude
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(omega * RAD);
  const decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD));
  const yy = Math.tan(eps * RAD / 2) ** 2;
  const eqTime = 4 / RAD * (yy * Math.sin(2 * L0 * RAD) - 2 * e * Math.sin(Ma * RAD)
    + 4 * e * yy * Math.sin(Ma * RAD) * Math.cos(2 * L0 * RAD) - 0.5 * yy * yy * Math.sin(4 * L0 * RAD)
    - 1.25 * e * e * Math.sin(2 * Ma * RAD));                    // minutes
  const solarMinutes = ut * 60 + eqTime + 4 * place.lon;          // true solar time
  const ha = (solarMinutes / 4 - 180) * RAD;                     // hour angle, 0 at solar noon
  const lat = place.lat * RAD;
  const cosZ = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha);
  let elevation = 90 - Math.acos(Math.max(-1, Math.min(1, cosZ))) / RAD;
  // the air bends low sunlight up a little (refraction), about half a degree at the horizon
  if (elevation > -0.575) elevation += (elevation > 5 ? 58.1 / Math.tan(elevation * RAD) - 0.07 / Math.tan(elevation * RAD) ** 3
    : 1735 - elevation * (518.2 - elevation * (103.4 - elevation * (12.79 - elevation * 0.711)))) / 3600;
  const azimuth = (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) / RAD + 180 + 360) % 360;
  return { elevation, azimuth };
}

// The direction towards the sun in the game's world (x = east, y = up, z = south), as [x, y, z].
export function sunDirection(place = PLACE, t = TIME) {
  const { elevation, azimuth } = sunPosition(place, t);
  const el = elevation * RAD, az = azimuth * RAD;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
}
