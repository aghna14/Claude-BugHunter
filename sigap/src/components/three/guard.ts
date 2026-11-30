/**
 * Low-poly security guard in a hansip / Linmas uniform.
 *
 * The returned pivots let a scene animate him: `rightArm` / `leftArm` for a
 * greeting wave or a two-handed shove, `body` for a polite bow or a forward
 * lean, and `head` for a nod. Shared by the landing gate and the login room.
 */
export function makeGuard(
  T: typeof import("three"),
  tm: <M extends { dispose: () => void }>(m: M) => M,
  tr: <G extends { dispose: () => void }>(g: G) => G,
) {
  const skinMat = tm(
    new T.MeshStandardMaterial({ color: 0xd6a276, roughness: 0.75, metalness: 0.05 }),
  );
  // Hansip / Linmas uniform: moss-green shirt and trousers.
  const shirtMat = tm(
    new T.MeshStandardMaterial({
      color: 0x2f6f3e,
      roughness: 0.62,
      metalness: 0.18,
      emissive: 0x102d18,
      emissiveIntensity: 0.5,
    }),
  );
  const pantsMat = tm(
    new T.MeshStandardMaterial({
      color: 0x1d4527,
      roughness: 0.72,
      metalness: 0.15,
      emissive: 0x0a1d10,
      emissiveIntensity: 0.35,
    }),
  );
  const capMat = tm(
    new T.MeshStandardMaterial({
      color: 0x2a6338,
      roughness: 0.5,
      metalness: 0.3,
      emissive: 0x0f2a16,
      emissiveIntensity: 0.45,
    }),
  );
  const darkMat = tm(
    new T.MeshStandardMaterial({ color: 0x02030a, roughness: 0.6, metalness: 0.4 }),
  );
  // Gold insignia (chest badge + cap emblem).
  const badgeMat = tm(
    new T.MeshStandardMaterial({
      color: 0xf2c14e,
      roughness: 0.34,
      metalness: 0.75,
      emissive: 0x3a2a00,
      emissiveIntensity: 0.35,
    }),
  );
  const bandMat = tm(
    new T.MeshStandardMaterial({ color: 0x0c1a10, roughness: 0.5, metalness: 0.4 }),
  );

  const root = new T.Group();
  const body = new T.Group();
  root.add(body);

  // Legs + shoes pivot at the hips so a scene can swing them for walking.
  const legGeo = tr(new T.CylinderGeometry(0.085, 0.1, 0.8, 12));
  const shoeGeo = tr(new T.BoxGeometry(0.17, 0.09, 0.28));
  const makeLeg = (side: number) => {
    const pivot = new T.Group();
    pivot.position.set(side * 0.11, 0.82, 0);
    const leg = new T.Mesh(legGeo, pantsMat);
    leg.position.y = -0.4;
    pivot.add(leg);
    const shoe = new T.Mesh(shoeGeo, darkMat);
    shoe.position.set(0, -0.77, 0.05);
    pivot.add(shoe);
    root.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Torso + belt + badge.
  const torso = new T.Mesh(tr(new T.CylinderGeometry(0.2, 0.16, 0.7, 14)), shirtMat);
  torso.position.set(0, 1.16, 0);
  body.add(torso);
  const belt = new T.Mesh(tr(new T.CylinderGeometry(0.176, 0.176, 0.08, 14)), darkMat);
  belt.position.set(0, 0.85, 0);
  body.add(belt);
  const buckle = new T.Mesh(tr(new T.BoxGeometry(0.07, 0.055, 0.02)), badgeMat);
  buckle.position.set(0, 0.85, 0.172);
  body.add(buckle);
  const badge = new T.Mesh(tr(new T.BoxGeometry(0.08, 0.1, 0.02)), badgeMat);
  badge.position.set(0.13, 1.33, 0.16);
  body.add(badge);

  // Arms pivoting at the shoulders.
  const armGeo = tr(new T.CylinderGeometry(0.06, 0.052, 0.6, 10));
  const handGeo = tr(new T.SphereGeometry(0.072, 12, 12));
  const makeArm = (side: number) => {
    const pivot = new T.Group();
    pivot.position.set(side * 0.235, 1.42, 0);
    const upper = new T.Mesh(armGeo, shirtMat);
    upper.position.y = -0.3;
    pivot.add(upper);
    const hand = new T.Mesh(handGeo, skinMat);
    hand.position.y = -0.64;
    pivot.add(hand);
    body.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Head + peaked cap.
  const neck = new T.Mesh(tr(new T.CylinderGeometry(0.06, 0.07, 0.09, 10)), skinMat);
  neck.position.set(0, 1.55, 0);
  body.add(neck);
  const head = new T.Mesh(tr(new T.SphereGeometry(0.145, 18, 18)), skinMat);
  head.position.set(0, 1.68, 0);
  head.scale.set(0.94, 1, 0.96);
  body.add(head);
  const capCrown = new T.Mesh(
    tr(new T.SphereGeometry(0.152, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)),
    capMat,
  );
  capCrown.position.set(0, 1.71, 0);
  body.add(capCrown);
  const brim = new T.Mesh(tr(new T.BoxGeometry(0.29, 0.03, 0.19)), darkMat);
  brim.position.set(0, 1.685, 0.135);
  body.add(brim);
  const band = new T.Mesh(
    tr(new T.CylinderGeometry(0.153, 0.153, 0.05, 18, 1, true)),
    bandMat,
  );
  band.position.set(0, 1.655, 0);
  body.add(band);
  // Gold cap emblem on the front of the peaked cap.
  const capEmblem = new T.Mesh(tr(new T.BoxGeometry(0.07, 0.075, 0.02)), badgeMat);
  capEmblem.position.set(0, 1.72, 0.146);
  body.add(capEmblem);

  return { root, body, leftArm, rightArm, head, leftLeg, rightLeg };
}
