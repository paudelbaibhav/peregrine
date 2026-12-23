// The little roadster's own list for crash damage. Its model has no bumpers of its own (they are one with the shell), so they are cut out of it by boxes.
// What every word means: DAMAGE_NOTES.md. Lengths in metres in the model's frame: x forward, y up, z to the right, 0 on the ground between the axles.
export const DAMAGE = {
  inner: './cars/mx5_inner.glb',       // tools/car_inner: python3 build.py mx5
  keep: /^(Car_(Seat|Headrest|Dash|Console|Steering|Wiper))/,
  // a light car: its nose is made softer, so that a hit at the same speed goes about as deep [estimate, from its mass]
  stiff: { front: [58, 850], rear: [52, 520], side: [26, 400], roof: [45, 1100] }, deepest: { front: 0.90, rear: 0.70 },
  paint: /Car_Paint/, lens: /Lens/, light: /^$/,
  parts: {
    bonnet: { nodes: /^Car_Bonnet/, back: 'metal', loose: 0.13, off: 0.95, tent: { from: [0.90, 0.81, 0], to: [1.98, 0.66, 0], at: 0.5, most: 0.22 }, hinge: { at: [0.92, 0.80, 0], axis: [0, 0, 1], open: [0.03, 0.16], rest: 0.08 } },
    boot: { nodes: /^Car_Boot/, back: 'metal', loose: 0.14, off: 0.8, tent: { from: [-1.66, 0.95, 0], to: [-2.25, 0.88, 0], at: 0.5, most: 0.10 }, hinge: { at: [-1.67, 0.95, 0], axis: [0, 0, -1], open: [0.02, 0.45], rest: 0.15 } },
    bumperF: { nodes: /^Car_(Shell|Splitter)/, box: { x: [1.80, 9], y: [-9, 0.56] }, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.14, off: 0.36, hang: { at: [1.95, 0.55, -0.70], axis: [0.94, 0, -0.35], swing: 0.32 } },
    bumperR: { nodes: /^Car_Shell/, box: { x: [-9, -1.86], y: [-9, 0.62] }, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.14, off: 0.38, hang: { at: [-2.05, 0.60, 0.70], axis: [0.94, 0, 0.35], swing: 0.32 } },
    doorFL: { nodes: /^Car_(Door|Handle)_L/, back: 'metal', loose: 0.16, off: 0.58, hinge: { at: [0.71, 0.5, -0.86], axis: [0, -1, 0], open: [0.03, 0.55], rest: 0.10 } },
    doorFR: { nodes: /^Car_(Door|Handle)_R/, back: 'metal', loose: 0.16, off: 0.58, hinge: { at: [0.71, 0.5, 0.86], axis: [0, 1, 0], open: [0.03, 0.55], rest: 0.10 } },
    headL: { nodes: /^Car_Lens_head/, box: { z: [-9, 0] }, stays: true, stiff: 0.5, crisp: 0.3, breaks: 0.025, off: 0.38, lamp: 'headL' }, headR: { nodes: /^Car_Lens_head/, stays: true, stiff: 0.5, crisp: 0.3, breaks: 0.025, off: 0.38, lamp: 'headR' },
    tailL: { nodes: /^Car_Lens_tail/, box: { z: [-9, 0] }, stays: true, stiff: 0.5, crisp: 0.3, breaks: 0.035, off: 0.42, lamp: 'tailL' }, tailR: { nodes: /^Car_Lens_tail/, stays: true, stiff: 0.5, crisp: 0.3, breaks: 0.035, off: 0.42, lamp: 'tailR' },
    screen: { nodes: /^Car_Glass/, box: { x: [0.22, 9], z: [-0.62, 0.62] }, glass: 'laminated', breaks: 0.05 },
    paneFL: { nodes: /^Car_Glass/, box: { z: [-9, -0.62] }, glass: 'tempered', breaks: 0.045 }, paneFR: { nodes: /^Car_Glass/, box: { z: [0.62, 9] }, glass: 'tempered', breaks: 0.045 }, paneB: { nodes: /^Car_Glass/, glass: 'tempered', breaks: 0.05 },
  },
};
