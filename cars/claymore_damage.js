// The Claymore's list for crash damage: its parts, where they are held and how much they take (the words: DAMAGE_NOTES.md). Written by tools/cars/finish.py from the car's own design.
// Metres, the model's frame: x forward, y up, z to the right, 0 on the ground between the axles.
export const DAMAGE = {
  inner: './cars/claymore_inner.glb',
  keep: /^(Cabin_(?!RoofLining|DoorCards|RoofConsole|Visor|Floor|Frit_Back|Frames)|Screen_|Meter_|Needle|Button|Gear_|Steer_|Horn|Handbrake|Pedal|Stalk|Lamp_|Sabre_Wiper|Sabre_Frit_Windscreen|Driver|Seat_)/,
  stiff: { front: [80, 1150], rear: [84, 900], side: [34, 520], roof: [66, 1650] },
  paint: /Sabre_(Paint|Stripe)/, lens: /Lens/, light: /Beam|DRL|Indicator|BrakeLight|TailLight|ReverseLight/,
  parts: {
    bonnet: { nodes: /^Sabre_Hood/, back: 'metal', loose: 0.13, off: 1.0, tent: { from: [1.21, 0.759, 0.0], to: [1.855, 0.571, 0.0], at: 0.5, most: 0.20 }, hinge: { at: [1.21, 0.759, 0.0], axis: [0, 0, 1], open: [0.03, 0.16], rest: 0.08 } },
    boot: { nodes: /^Sabre_(Trunk_Lid|Spine|Louvre|Spoiler)/, back: 'metal', loose: 0.15, off: 0.95, tent: { from: [-1.04, 1.025, 0.0], to: [-2.002, 0.846, 0.0], at: 0.55, most: 0.10 }, hinge: { at: [-1.04, 1.025, 0.0], axis: [0, 0, -1], open: [0.02, 0.40], rest: 0.14 } },
    bumperFL: { nodes: /^Sabre_(Bumper_Front|BarFront|LowerFront|Mouth|FogLamps)/, box: { z: [-9, -0.42] }, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.10, off: 0.34, hang: { at: [1.709, 0.48, -0.755], axis: [0.35, 0, 0.94], swing: 0.3 } },
    bumperFR: { nodes: /^Sabre_(Bumper_Front|BarFront|LowerFront|Mouth|FogLamps)/, box: { z: [0.42, 9] }, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.10, off: 0.34, hang: { at: [1.709, 0.48, 0.755], axis: [-0.35, 0, 0.94], swing: 0.3 } },
    bumperFC: { nodes: /^Sabre_(Bumper_Front|BarFront|LowerFront|Mouth|FogLamps)/, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.22, off: 0.42, hang: { at: [1.985, 0.46, 0.4], axis: [0.94, 0, 0.35], swing: 0.24 } },
    bumperRL: { nodes: /^Sabre_(Bumper_Rear|BarRear|LowerRear)/, box: { z: [-9, -0.42] }, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.10, off: 0.36, hang: { at: [-1.769, 0.6, -0.839], axis: [0.35, 0, -0.94], swing: 0.3 } },
    bumperRR: { nodes: /^Sabre_(Bumper_Rear|BarRear|LowerRear)/, box: { z: [0.42, 9] }, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.10, off: 0.36, hang: { at: [-1.769, 0.6, 0.839], axis: [-0.35, 0, -0.94], swing: 0.3 } },
    bumperRC: { nodes: /^Sabre_(Bumper_Rear|BarRear|LowerRear|Rear|PipeHole|Diffuser|Plate|Exhaust|Reflector)/, crisp: 0.55, back: 'plastic', under: 'plastic', loose: 0.24, off: 0.44, hang: { at: [-2.113, 0.7, -0.4], axis: [0.94, 0, -0.35], swing: 0.26 } },
    doorFL: { nodes: /^Sabre_(Door_Front_L|Handle_FL)/, with: /^(Cabin_DoorCards|Door_FL)/, box: { x: [-0.45, 9], z: [-9, 0] }, back: 'metal', loose: 0.18, off: 0.64, hinge: { at: [0.942, 0.55, -0.893], axis: [0, -1, 0], open: [0.03, 0.50], rest: 0.10 } },
    doorFR: { nodes: /^Sabre_(Door_Front_R|Handle_FR)/, with: /^(Cabin_DoorCards|Door_FR)/, box: { x: [-0.45, 9], z: [0, 9] }, back: 'metal', loose: 0.18, off: 0.64, hinge: { at: [0.942, 0.55, 0.893], axis: [0, 1, 0], open: [0.03, 0.50], rest: 0.10 } },
    mirrorL: { nodes: /^Sabre_(Mirror|MirrorGlass|Repeater)_L/, stiff: 0.8, back: 'plastic', under: 'plastic', breaks: 0.02, loose: 0.05, off: 0.10, hang: { at: [0.78, 0.842, -0.77], axis: [1, 0, 0], swing: 1.2 } },
    mirrorR: { nodes: /^Sabre_(Mirror|MirrorGlass|Repeater)_R/, stiff: 0.8, back: 'plastic', under: 'plastic', breaks: 0.02, loose: 0.05, off: 0.10, hang: { at: [0.78, 0.842, 0.77], axis: [-1, 0, 0], swing: 1.2 } },
    headL: { stays: true, nodes: /^Sabre_(Headlamp|HeadBeam|DRL)_L|^Sabre_Indicator_FL/, stiff: 0.5, crisp: 0.3, breaks: 0.025, off: 0.40, lamp: 'headL' },
    headR: { stays: true, nodes: /^Sabre_(Headlamp|HeadBeam|DRL)_R|^Sabre_Indicator_FR/, stiff: 0.5, crisp: 0.3, breaks: 0.025, off: 0.40, lamp: 'headR' },
    // the lenses are one piece from side to side: each half breaks by itself
    tailL: { stays: true, nodes: /^Sabre_(Tail|Stop|Reverse)_L|^Sabre_Indicator_RL|^Sabre_Taillamp/, box: { z: [-9, 0] }, stiff: 0.5, crisp: 0.3, breaks: 0.035, off: 0.45, lamp: 'tailL' },
    tailR: { stays: true, nodes: /^Sabre_(Tail|Stop|Reverse)_R|^Sabre_Indicator_RR|^Sabre_Taillamp/, stiff: 0.5, crisp: 0.3, breaks: 0.035, off: 0.45, lamp: 'tailR' },
    screen: { nodes: /^Sabre_Glass_Windscreen/, glass: 'laminated', breaks: 0.05 },
    paneFL: { nodes: /^Sabre_Glass_Front_L/, glass: 'tempered', breaks: 0.045 }, paneFR: { nodes: /^Sabre_Glass_Front_R/, glass: 'tempered', breaks: 0.045 },
    paneRL: { nodes: /^Sabre_Glass_Quarter_L/, glass: 'tempered', breaks: 0.05 }, paneRR: { nodes: /^Sabre_Glass_Quarter_R/, glass: 'tempered', breaks: 0.05 }, paneB: { nodes: /^Sabre_Glass_Back/, glass: 'tempered', breaks: 0.05 },
    sillL: { nodes: /^Sabre_Sills/, box: { z: [-9, 0] }, crisp: 0.5, back: 'plastic', under: 'plastic', loose: 0.10, off: 0.20, hang: { at: [-0.999, 0.2, -0.852], axis: [0, 0, 1], swing: 0.08 } },
    sillR: { nodes: /^Sabre_Sills/, crisp: 0.5, back: 'plastic', under: 'plastic', loose: 0.10, off: 0.20, hang: { at: [-0.999, 0.2, 0.852], axis: [0, 0, 1], swing: 0.08 } },
  },
};
