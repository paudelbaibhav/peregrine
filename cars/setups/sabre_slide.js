// The Sabre for sliding: most of the push goes to the back, the back is stiffer than the front, the front wheels turn further, and
// the car starts with its stability control off (T brings it back).
export default {
  title: 'Slide', line: 'More push at the back, more lock, no safety net',
  times: { 'ride.springR': 1.3, 'ride.damperR': 1.2, maxSteerDeg: 1.2, viscousTransfer: 0.5 },
  set: { frontDriveShare: 0.32, axleDiffs: 'locked', stability: false },
};
