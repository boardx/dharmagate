// Hand-picked centres on the published 768 × 511 CA&A labelled site plan.
// Pixel origin is the top left; scene east is +x and scene north is −z.
// These three non-collinear ties register the plan to the compressed walking
// scene. They do not define the scale or phase of an individual monument.
export const campusPlanTies = {
  temple3: { pixel: [529, 369], scene: [-4.5, 7] },
  monastery9: { pixel: [411, 193], scene: [7.65, 0.9] },
  temple14: { pixel: [163, 277], scene: [-4.5, -8] },
};

export function campusPositionFromPlan(u, v) {
  const {temple3: origin, monastery9: court, temple14: northTemple} = campusPlanTies;
  const [u0, v0] = origin.pixel;
  const du1 = court.pixel[0] - u0, dv1 = court.pixel[1] - v0;
  const du2 = northTemple.pixel[0] - u0, dv2 = northTemple.pixel[1] - v0;
  const determinant = du1 * dv2 - du2 * dv1;
  const a = ((u - u0) * dv2 - (v - v0) * du2) / determinant;
  const b = (du1 * (v - v0) - dv1 * (u - u0)) / determinant;
  const [x0, z0] = origin.scene;
  return {
    x: x0 + a * (court.scene[0] - x0) + b * (northTemple.scene[0] - x0),
    z: z0 + a * (court.scene[1] - z0) + b * (northTemple.scene[1] - z0),
  };
}

// Inverse of the same three-point affine fit. Values are pixels in the referenced
// 768 × 511 plate, not surveyed ground coordinates.
export function campusPixelFromPosition(x,z){
  const {temple3:o,monastery9:m,temple14:n}=campusPlanTies;
  const ax=m.scene[0]-o.scene[0],az=m.scene[1]-o.scene[1];
  const bx=n.scene[0]-o.scene[0],bz=n.scene[1]-o.scene[1];
  const dx=x-o.scene[0],dz=z-o.scene[1],det=ax*bz-bx*az;
  const a=(dx*bz-dz*bx)/det,b=(ax*dz-az*dx)/det;
  return o.pixel.map((v,i)=>v+a*(m.pixel[i]-v)+b*(n.pixel[i]-v));
}

// Pixel references are approximate hand-read centres/labels on the 768 × 511 CA&A
// diagram. M5 is separately documented; that diagram does not supply its own pin.
export const campusPlanBuildings=[
  ['M1',[607,142]],['M1A',[618,334]],['M1B',[515,274]],['M4',[565,151]],['M5',null],
  ['M6',[510,167]],['M7',[482,176]],['M8',[447,184]],['M9',campusPlanTies.monastery9.pixel],
  ['M10',[375,201]],['M11',[339,209]],['T2',[384,103]],['T3',campusPlanTies.temple3.pixel],
  ['T12',[322,309]],['T13',[250,295]],['T14',campusPlanTies.temple14.pixel],['T-SARAI',[396,58]],
];
