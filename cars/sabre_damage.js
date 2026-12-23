// The Sabre's own list for crash damage: which parts it has, where they are held and how much they take. What a crash does with them is
// the same for every car (damage.js, damageview.js); DAMAGE_NOTES.md says what each word means. Lengths in metres, in the model's frame:
// x forward, y up, z to the right, 0 on the ground between the axles. breaks, loose and off are metres of crush at that part.
export const DAMAGE = {
  inner: './cars/sabre_inner.glb',     // what is behind the skin (tools/car_inner)
  // never bent: the cabin (but its lining, that lies on the sheets) with whoever sits in it, the wheels (they are moved whole), and what the windscreen's drops and wipers lie on
  keep: /^(Cabin_(?!RoofLining|DoorCards|Shelf|RoofConsole|Visor|Floor|Frit_Back)|Screen_|Meter_|Needle|Button|Steer_|Horn|Gear_|Handbrake|Pedal|Stalk|Lamp_|Sabre_Wiper|Sabre_Frit_Windscreen|Driver|Seat_)/,
  // kN per metre of width and kN per square metre (damage.js says where the front's come from)
  stiff: { front: [74, 1086], rear: [66, 640], side: [28, 420], roof: [60, 1500] },
  paint: /Sabre_Paint/, lens: /Lens/, light: /Beam|DRL|Indicator|BrakeLight|TailLight|ReverseLight/,
  parts: {
    bonnet: { nodes: /^Sabre_(Hood|Scoop)/, back: 'metal', loose: 0.13, off: 1.05, tent: { from: [0.98, 0.96, 0], to: [2.11, 0.76, 0], at: 0.50, most: 0.24 },
      hinge: { at: [0.98, 0.95, 0], axis: [0, 0, 1], open: [0.03, 0.16], rest: 0.075 } },
    boot: { nodes: /^Sabre_Trunk_Lid/, back: 'metal', loose: 0.14, off: 0.95, tent: { from: [-1.88, 1.12, 0], to: [-2.30, 0.95, 0], at: 0.5, most: 0.10 },
      hinge: { at: [-1.86, 1.12, 0], axis: [0, 0, -1], open: [0.02, 0.50], rest: 0.16 } },
    bumperFL: { nodes: /^Sabre_Bumper_Front/, box: { z: [-9, -0.47] }, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.10, off: 0.34, hang: { at: [1.62, 0.55, -0.84], axis: [0.35, 0, 0.94], swing: 0.34 } },
    bumperFR: { nodes: /^Sabre_Bumper_Front/, box: { z: [0.47, 9] }, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.10, off: 0.34, hang: { at: [1.62, 0.55, 0.84], axis: [-0.35, 0, 0.94], swing: 0.34 } },
    bumperFC: { nodes: /^Sabre_Bumper_Front/, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.22, off: 0.42, hang: { at: [2.10, 0.74, 0.44], axis: [0.94, 0, 0.35], swing: 0.30 } },
    bumperRL: { nodes: /^Sabre_Bumper_Rear/, box: { z: [-9, -0.42] }, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.10, off: 0.36, hang: { at: [-1.62, 0.62, -0.85], axis: [0.35, 0, -0.94], swing: 0.34 } },
    bumperRR: { nodes: /^Sabre_Bumper_Rear/, box: { z: [0.42, 9] }, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.10, off: 0.36, hang: { at: [-1.62, 0.62, 0.85], axis: [-0.35, 0, -0.94], swing: 0.34 } },
    bumperRC: { nodes: /^Sabre_Bumper_Rear/, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.24, off: 0.44, hang: { at: [-2.24, 0.74, -0.40], axis: [0.94, 0, -0.35], swing: 0.30 } },
    doorFL: { nodes: /^Sabre_Door_Front_L/, with: /^(Cabin_DoorCards|Door_FL)/, box: { x: [-0.27, 9], z: [-9, 0] }, back: 'metal', loose: 0.17, off: 0.62, hinge: { at: [0.86, 0.6, -0.86], axis: [0, -1, 0], open: [0.03, 0.55], rest: 0.10 } },
    doorFR: { nodes: /^Sabre_Door_Front_R/, with: /^(Cabin_DoorCards|Door_FR)/, box: { x: [-0.27, 9], z: [0, 9] }, back: 'metal', loose: 0.17, off: 0.62, hinge: { at: [0.86, 0.6, 0.86], axis: [0, 1, 0], open: [0.03, 0.55], rest: 0.10 } },
    doorRL: { nodes: /^Sabre_Door_Rear_L/, with: /^(Cabin_DoorCards|Door_RL)/, box: { x: [-9, -0.27], z: [-9, 0] }, back: 'metal', loose: 0.19, off: 0.66, hinge: { at: [-0.26, 0.6, -0.86], axis: [0, -1, 0], open: [0.03, 0.45], rest: 0.08 } },
    doorRR: { nodes: /^Sabre_Door_Rear_R/, with: /^(Cabin_DoorCards|Door_RR)/, box: { x: [-9, -0.27], z: [0, 9] }, back: 'metal', loose: 0.19, off: 0.66, hinge: { at: [-0.26, 0.6, 0.86], axis: [0, 1, 0], open: [0.03, 0.45], rest: 0.08 } },
    mirrorL: { nodes: /^Sabre_(Mirror|MirrorGlass|Repeater)_L/, stiff: 0.8, back: 'plastic', under: 'plastic', breaks: 0.02, loose: 0.05, off: 0.10, hang: { at: [0.58, 0.95, -0.82], axis: [1, 0, 0], swing: 1.2 } },
    mirrorR: { nodes: /^Sabre_(Mirror|MirrorGlass|Repeater)_R/, stiff: 0.8, back: 'plastic', under: 'plastic', breaks: 0.02, loose: 0.05, off: 0.10, hang: { at: [0.58, 0.95, 0.82], axis: [-1, 0, 0], swing: 1.2 } },
    headL: { stays: true, nodes: /^Sabre_(Headlamp|DRL)_L|^Sabre_Indicator_FL/, stiff: 0.5, crisp: 0.3, breaks: 0.025, off: 0.40, lamp: 'headL' },
    headR: { stays: true, nodes: /^Sabre_(Headlamp|DRL)_R|^Sabre_Indicator_FR/, stiff: 0.5, crisp: 0.3, breaks: 0.025, off: 0.40, lamp: 'headR' },
    tailL: { stays: true, nodes: /^Sabre_(Taillamp|Tail|Stop|Reverse)_L|^Sabre_Indicator_RL/, stiff: 0.5, crisp: 0.3, breaks: 0.035, off: 0.45, lamp: 'tailL' },
    tailR: { stays: true, nodes: /^Sabre_(Taillamp|Tail|Stop|Reverse)_R|^Sabre_Indicator_RR/, stiff: 0.5, crisp: 0.3, breaks: 0.035, off: 0.45, lamp: 'tailR' },
    screen: { nodes: /^Sabre_Glass_Windscreen/, glass: 'laminated', breaks: 0.05 },
    paneFL: { nodes: /^Sabre_Glass_Front_L/, glass: 'tempered', breaks: 0.045 }, paneFR: { nodes: /^Sabre_Glass_Front_R/, glass: 'tempered', breaks: 0.045 },
    paneRL: { nodes: /^Sabre_Glass_(Rear|Quarter)_L/, glass: 'tempered', breaks: 0.05 }, paneRR: { nodes: /^Sabre_Glass_(Rear|Quarter)_R/, glass: 'tempered', breaks: 0.05 },
    paneB: { nodes: /^Sabre_Glass_Back/, glass: 'tempered', breaks: 0.05 },
    sillL: { nodes: /^Sabre_Sills/, box: { z: [-9, 0] }, crisp: 0.5, back: 'plastic', under: 'plastic', loose: 0.10, off: 0.20, hang: { at: [-0.98, 0.24, -0.86], axis: [0, 0, 1], swing: 0.10 } },
    sillR: { nodes: /^Sabre_Sills/, crisp: 0.5, back: 'plastic', under: 'plastic', loose: 0.10, off: 0.20, hang: { at: [-0.98, 0.24, 0.86], axis: [0, 0, 1], swing: 0.10 } },
    trimFL: { stays: true, nodes: /^Sabre_ArchTrim/, box: { x: [0, 9], z: [-9, 0] }, crisp: 0.5, under: 'plastic', off: 0.26 }, trimFR: { stays: true, nodes: /^Sabre_ArchTrim/, box: { x: [0, 9] }, crisp: 0.5, under: 'plastic', off: 0.26 },
    trimRL: { stays: true, nodes: /^Sabre_ArchTrim/, box: { z: [-9, 0] }, crisp: 0.5, under: 'plastic', off: 0.26 }, trimRR: { stays: true, nodes: /^Sabre_ArchTrim/, crisp: 0.5, under: 'plastic', off: 0.26 },
  },
};
