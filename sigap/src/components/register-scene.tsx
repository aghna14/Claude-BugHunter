"use client";

import { useEffect, useRef } from "react";
import type * as THREE_NS from "three";
import { makeGuard } from "./three/guard";
import { makeRadialTexture, smoothstep } from "./three/utils";

/**
 * Full-screen animated backdrop for the registration page.
 *
 * Two hansip guards walk in from opposite sides of the reception room, meet in
 * the middle and press the torn registration card back together (the HTML card
 * halves animate on the same beat). Kept deliberately calm so the motion reads
 * as soft and believable rather than frantic.
 */
export function RegisterScene({
  className,
  onReady,
}: {
  className?: string;
  /** Fires once the room has painted its first frame. */
  onReady?: () => void;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    let disposed = false;
    let raf = 0;
    const cleanups: Array<() => void> = [];
    const pointer = { x: 0, y: 0 };
    const raw = { x: 0, y: 0 };

    const boot = async () => {
      const T = await import("three");
      if (disposed) return;
      const el = mountRef.current;
      if (!el) return;

      let width = el.clientWidth || 900;
      let height = el.clientHeight || 640;
      const narrow = width < 1024;

      let webgl: THREE_NS.WebGLRenderer;
      try {
        webgl = new T.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        });
      } catch {
        return; // WebGL unavailable — the CSS backdrop remains.
      }
      webgl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
      webgl.setSize(width, height);
      webgl.setClearColor(0x000000, 0);
      webgl.outputColorSpace = T.SRGBColorSpace;
      webgl.toneMapping = T.ACESFilmicToneMapping;
      webgl.toneMappingExposure = 1.05;
      const canvas = webgl.domElement;
      canvas.style.width = "100%";
      canvas.style.height = "100%";
      canvas.style.display = "block";
      el.appendChild(canvas);

      const geometries: Array<{ dispose: () => void }> = [];
      const materials: Array<{ dispose: () => void }> = [];
      const tr = <G extends { dispose: () => void }>(g: G): G => {
        geometries.push(g);
        return g;
      };
      const tm = <M extends { dispose: () => void }>(m: M): M => {
        materials.push(m);
        return m;
      };

      const scene = new T.Scene();
      scene.fog = new T.FogExp2(0x060812, 0.03);

      const camera = new T.PerspectiveCamera(narrow ? 56 : 46, width / height, 0.1, 180);
      const camBase = narrow
        ? new T.Vector3(0, 1.55, 5.4)
        : new T.Vector3(0, 1.92, 7.8);
      const lookBase = narrow
        ? new T.Vector3(0, 1.28, 1.3)
        : new T.Vector3(0, 1.38, 0);
      camera.position.copy(camBase);
      camera.lookAt(lookBase);

      /* --- lights ------------------------------------------------------ */
      scene.add(new T.AmbientLight(0x30406e, 1.02));
      scene.add(new T.HemisphereLight(0x7d8bff, 0x04060e, 0.55));
      const keyLight = new T.PointLight(0x8b93ff, 120, 70, 2);
      keyLight.position.set(0, 6, 8);
      scene.add(keyLight);
      const leftWarm = new T.PointLight(0xffd9a0, 40, 18, 2);
      leftWarm.position.set(-3.4, 2.8, 3.4);
      scene.add(leftWarm);
      const rightWarm = new T.PointLight(0xffd9a0, 40, 18, 2);
      rightWarm.position.set(3.4, 2.8, 3.4);
      scene.add(rightWarm);
      const cyanLight = new T.PointLight(0x22d3ee, 70, 52, 2);
      cyanLight.position.set(-8, 4.4, -3);
      scene.add(cyanLight);
      const violetLight = new T.PointLight(0xd946ef, 62, 52, 2);
      violetLight.position.set(8, 3.6, -6);
      scene.add(violetLight);

      /* --- floor & grid ------------------------------------------------ */
      const floor = new T.Mesh(
        tr(new T.PlaneGeometry(32, 46)),
        tm(new T.MeshStandardMaterial({ color: 0x070a16, metalness: 0.55, roughness: 0.46 })),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, 0, -3);
      scene.add(floor);

      const grid = new T.GridHelper(46, 46, 0x3a49d0, 0x18214a);
      grid.position.set(0, 0.02, -3);
      const gridMat = grid.material as THREE_NS.Material;
      gridMat.transparent = true;
      gridMat.opacity = 0.4;
      gridMat.depthWrite = false;
      tr(grid.geometry);
      tm(gridMat);
      scene.add(grid);

      /* --- room shell -------------------------------------------------- */
      const wallMat = tm(
        new T.MeshStandardMaterial({ color: 0x0a0f22, metalness: 0.35, roughness: 0.72 }),
      );
      const BACK_Z = -9;
      for (const side of [-1, 1]) {
        const wall = new T.Mesh(tr(new T.BoxGeometry(0.3, 8, 20)), wallMat);
        wall.position.set(side * 8.6, 4, -4);
        scene.add(wall);
      }
      const backWall = new T.Mesh(tr(new T.BoxGeometry(17.5, 8, 0.3)), wallMat);
      backWall.position.set(0, 4, BACK_Z);
      scene.add(backWall);
      const ceiling = new T.Mesh(tr(new T.BoxGeometry(17.5, 0.3, 20)), wallMat);
      ceiling.position.set(0, 8, -4);
      scene.add(ceiling);

      /* --- back-wall emblem ------------------------------------------- */
      const coreGroup = new T.Group();
      coreGroup.position.set(0, 4.7, BACK_Z + 0.35);
      scene.add(coreGroup);
      const ringGeo = tr(new T.TorusGeometry(1.6, 0.045, 12, 150));
      const ringMat = tm(
        new T.MeshBasicMaterial({
          color: 0x818cf8,
          transparent: true,
          opacity: 0.75,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const coreRing = new T.Mesh(ringGeo, ringMat);
      coreGroup.add(coreRing);
      const coreRing2 = new T.Mesh(ringGeo, ringMat);
      coreRing2.rotation.x = Math.PI / 2.4;
      coreGroup.add(coreRing2);
      const coreGlow = new T.Mesh(
        tr(new T.SphereGeometry(0.8, 24, 24)),
        tm(
          new T.MeshBasicMaterial({
            color: 0x6366f1,
            transparent: true,
            opacity: 0.32,
            blending: T.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );
      coreGroup.add(coreGlow);

      /* --- ceiling light strips --------------------------------------- */
      const stripMat = tm(
        new T.MeshBasicMaterial({
          color: 0x8fa0ff,
          transparent: true,
          opacity: 0.6,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      for (const x of [-4.6, 0, 4.6]) {
        const strip = new T.Mesh(tr(new T.BoxGeometry(0.12, 0.06, 14)), stripMat);
        strip.position.set(x, 7.85, -4);
        scene.add(strip);
      }

      /* --- particles --------------------------------------------------- */
      const particleCount = narrow ? 420 : 900;
      const particlePos = new Float32Array(particleCount * 3);
      for (let i = 0; i < particleCount; i++) {
        particlePos[i * 3] = (Math.random() - 0.5) * 32;
        particlePos[i * 3 + 1] = Math.random() * 9;
        particlePos[i * 3 + 2] = 12 - Math.random() * 42;
      }
      const particleGeo = tr(new T.BufferGeometry());
      particleGeo.setAttribute("position", new T.BufferAttribute(particlePos, 3));
      const particles = new T.Points(
        particleGeo,
        tm(
          new T.PointsMaterial({
            color: 0x9fb0ff,
            size: 0.045,
            transparent: true,
            opacity: 0.5,
            depthWrite: false,
            blending: T.AdditiveBlending,
            sizeAttenuation: true,
          }),
        ),
      );
      scene.add(particles);

      /* --- the two guards --------------------------------------------- */
      const makeShadow = (x: number, z: number) => {
        const shadow = new T.Mesh(
          tr(new T.PlaneGeometry(1.7, 1.7)),
          tm(
            new T.MeshBasicMaterial({
              map: makeRadialTexture(T, "#000000"),
              transparent: true,
              opacity: 0.5,
              depthWrite: false,
            }),
          ),
        );
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.set(x, 0.045, z - 0.1);
        scene.add(shadow);
        return shadow;
      };

      const leftGuard = makeGuard(T, tm, tr);
      const rightGuard = makeGuard(T, tm, tr);

      const wideStart = 6.3;
      const wideTarget = 2.85;
      const nearStart = 2.3;
      const nearTarget = 0.58;

      const guardZ = narrow ? 1.95 : 0.95;
      const startX = narrow ? nearStart : wideStart;
      const targetX = narrow ? nearTarget : wideTarget;
      const guardScale = narrow ? 0.92 : 1.2;
      const faceYaw = narrow ? 0.98 : 1.2;

      leftGuard.root.position.set(-startX, 0, guardZ);
      leftGuard.root.rotation.y = faceYaw;
      leftGuard.root.scale.setScalar(guardScale);
      scene.add(leftGuard.root);

      rightGuard.root.position.set(startX, 0, guardZ);
      rightGuard.root.rotation.y = -faceYaw;
      rightGuard.root.scale.setScalar(guardScale);
      scene.add(rightGuard.root);

      const leftShadow = makeShadow(-targetX, guardZ);
      const rightShadow = makeShadow(targetX, guardZ);

      /* --- interaction ------------------------------------------------- */
      const reduceMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const setPointerFromEvent = (clientX: number, clientY: number) => {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        raw.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        raw.y = -(((clientY - rect.top) / rect.height) * 2 - 1);
      };
      const onPointerMove = (event: PointerEvent) =>
        setPointerFromEvent(event.clientX, event.clientY);
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      cleanups.push(() => window.removeEventListener("pointermove", onPointerMove));

      const onResize = () => {
        const w = el.clientWidth;
        const h = el.clientHeight;
        if (!w || !h) return;
        width = w;
        height = h;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        webgl.setSize(w, h);
      };
      window.addEventListener("resize", onResize);
      cleanups.push(() => window.removeEventListener("resize", onResize));

      /* --- render loop ------------------------------------------------- */
      const clock = new T.Clock();
      let elapsed = 0;
      let started = false;
      const camPos = new T.Vector3();
      const look = new T.Vector3();

      const walkLegs = (
        g: ReturnType<typeof makeGuard>,
        swing: number,
        bob: number,
      ) => {
        g.leftLeg.rotation.x = swing;
        g.rightLeg.rotation.x = -swing;
        g.root.position.y = bob;
      };

      const poseGuard = (
        g: ReturnType<typeof makeGuard>,
        dir: number,
        swing: number,
        press: number,
        settle: number,
        idle: number,
        t: number,
      ) => {
        // Arms swing opposite the legs, then fold forward to press the card.
        const sway = swing * 0.75;
        const shove = press * 1.18;
        g.leftArm.rotation.x = -0.05 + sway - shove + settle * 0.6;
        g.rightArm.rotation.x = -0.05 - sway - shove + settle * 0.6;
        g.leftArm.rotation.z = -0.05 + press * 0.24;
        g.rightArm.rotation.z = 0.05 - press * 0.24;
        // Weight shift: lean into the push and settle back afterwards.
        g.body.rotation.x = press * 0.11 + idle * 0.5;
        g.body.rotation.y = Math.sin(t * 0.9 + dir) * 0.022 - press * 0.05;
        g.head.rotation.y = dir * 0.1 - press * 0.06;
        g.head.rotation.x = press * 0.09;
        g.root.rotation.y = dir * (faceYaw + press * 0.07);
      };

      const tick = () => {
        raf = requestAnimationFrame(tick);
        const dt = Math.min(clock.getDelta(), 0.05);
        if (document.hidden) return;
        elapsed += dt;
        const t = elapsed;

        // Parallax.
        pointer.x += (raw.x - pointer.x) * Math.min(1, dt * 4);
        pointer.y += (raw.y - pointer.y) * Math.min(1, dt * 4);
        camPos.copy(camBase);
        camPos.x += pointer.x * 0.3;
        camPos.y += -pointer.y * 0.14;
        if (!reduceMotion) camPos.y += Math.sin(t * 0.5) * 0.02;
        camera.position.copy(camPos);
        look.copy(lookBase);
        look.x += pointer.x * 0.36;
        look.y += -pointer.y * 0.22;
        camera.lookAt(look);

        // Walk in from the sides, arrive, press the halves together, relax.
        const walk = reduceMotion ? 1 : smoothstep(0.35, 1.75, t);
        const walking = reduceMotion ? 0 : 1 - smoothstep(1.62, 1.9, t);
        const stride = Math.sin((t - 0.35) * 7);
        const swing = reduceMotion ? 0 : stride * 0.42 * walking;
        const bob = reduceMotion ? 0 : Math.abs(Math.cos((t - 0.35) * 7)) * 0.028 * walking;

        const press =
          reduceMotion ? 0 : smoothstep(1.82, 2.2, t) * (1 - smoothstep(2.5, 3.1, t));
        const settle = reduceMotion ? 0.3 : smoothstep(2.55, 3.25, t);
        const idle = reduceMotion ? 0 : Math.sin(t * 1.1) * 0.014;
        // They lean a few centimetres into the card as they close the seam.
        const shove = press * 0.07;

        const lx = -startX + (startX - targetX) * walk + shove;
        const rx = startX - (startX - targetX) * walk - shove;
        leftGuard.root.position.x = lx;
        leftGuard.root.position.z = guardZ;
        rightGuard.root.position.x = rx;
        rightGuard.root.position.z = guardZ;
        leftShadow.position.x = lx;
        rightShadow.position.x = rx;

        walkLegs(leftGuard, swing, bob);
        walkLegs(rightGuard, -swing, bob);

        poseGuard(leftGuard, 1, swing, press, settle, idle, t);
        poseGuard(rightGuard, -1, -swing, press, settle, idle, t);

        // Ambience.
        particles.rotation.y += dt * 0.012;
        keyLight.intensity = 112 + Math.sin(t * 1.4) * 14;
        leftWarm.intensity = 36 + Math.sin(t * 1.2 + 1) * 6;
        rightWarm.intensity = 36 + Math.sin(t * 1.2 + 2) * 6;
        coreGroup.rotation.z += dt * 0.12;
        coreRing2.rotation.z -= dt * 0.2;
        coreGlow.scale.setScalar(1 + Math.sin(t * 1.5) * 0.05);

        webgl.render(scene, camera);

        if (!started) {
          started = true;
          onReadyRef.current?.();
        }
      };
      tick();

      cleanups.push(() => {
        cancelAnimationFrame(raf);
        geometries.forEach((g) => g.dispose());
        materials.forEach((m) => m.dispose());
        webgl.dispose();
        webgl.domElement.remove();
      });
    };

    void boot();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      cleanups.forEach((fn) => fn());
    };
  }, []);

  return <div ref={mountRef} className={className} />;
}