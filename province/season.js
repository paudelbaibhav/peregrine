// The colours of what grows, all in one place (Dec 29). The photos of the road were taken in the rains: deep green trees, wet grass, young rice. Another time of the year is another set of these numbers.
// leaf: every tree and bush; lush, blade: the grass of the ground's picture and its blades; rice: from the greenest plot to the ripest; stubble: fields that are cut
export const SEASON = { leaf: [0.40, 0.47, 0.60], lush: [[0.40, 0.72, 0.34], [0.58, 0.82, 0.44]], blade: [[0.42, 0.66, 0.36], [0.64, 0.74, 0.44]], rice: [[0.28, 0.66, 0.80], [0.46, 0.78, 0.80]], stubble: [0.62, 0.74, 0.46] };
export const v3 = (a) => `vec3( ${a.map((v) => v.toFixed(3)).join(', ')} )`;
