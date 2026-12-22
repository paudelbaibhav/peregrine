// The Sabre for the climb: shorter gearing for the switchbacks, stiffer springs and dampers so it changes direction quicker, and
// a little more brake at the back. It gives away top speed. (What can be changed, and how far: setup.js.)
export default {
  title: 'Mountain', line: 'Short gears and a firm ride for the switchbacks',
  times: { finalDrive: 1.1, 'ride.springF': 1.2, 'ride.springR': 1.25, 'ride.damperF': 1.2, 'ride.damperR': 1.25, cgHeight: 0.97 },
  set: { brakeFront: 0.64 },
};
