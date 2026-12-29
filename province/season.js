// The colours of what grows, all in one place (Dec 29). The photos of the road were taken in the rains: deep green trees, wet grass, young rice. Another time of the year is another set of these numbers.
// leaf: every tree and bush; lush, blade: the grass of the ground's picture and its blades; rice: from the greenest plot to the ripest; stubble: fields that are cut
export const SEASON = { leaf: [0.26, 0.31, 0.385], lush: [[0.25, 0.52, 0.21], [0.32, 0.56, 0.24]], blade: [[0.21, 0.45, 0.17], [0.29, 0.48, 0.19]], rice: [[0.24, 0.60, 0.66], [0.38, 0.70, 0.66]], stubble: [0.62, 0.74, 0.46] };
export const v3 = (a) => `vec3( ${a.map((v) => v.toFixed(3)).join(', ')} )`;
