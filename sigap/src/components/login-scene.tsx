"use client";

import { useEffect, useRef } from "react";
import type * as THREE_NS from "three";
import { makeGuard } from "./three/guard";
import { makeRadialTexture, smoothstep } from "./three/utils";

/**
 * Full-screen animated backdrop for the login page.
 *
 * A hansip / Linmas guard stands in the dark reception room and, right after
 * the page settles, thrusts both hands forward to "push" the login card into
 * place (the HTML card animates on the same beat). After the shove he relaxes
 * into a welcoming wave and idles with a light breathing motion.
 */
export function LoginScene({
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
      const narrow = width < 1280;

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
      webgl.toneMappingExposure = 1.06;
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
      scene.fog = new T.FogExp2(0x05060d, 0.032);

      const camera = new T.PerspectiveCamera(narrow ? 56 : 46, width / height, 0.1, 180);
      const camBase = narrow
        ? new T.Vector3(0, 1.5, 5.2)
        : new T.Vector3(0.5, 1.98, 7.6);
      const lookBase = narrow
        ? new T.Vector3(0, 1.3, 1.5)
        : new T.Vector3(0.4, 1.5, 0);
      camera.position.copy(camBase);
      camera.lookAt(lookBase);

      /* --- lights ------------------------------------------------------ */
      scene.add(new T.AmbientLight(0x33406e, 1.05));
      scene.add(new T.HemisphereLight(0x6d7bff, 0x04060e, 0.55));
      const keyLight = new T.PointLight(0x8b93ff, 130, 70, 2);
      keyLight.position.set(0.5, 6, 8);
      scene.add(keyLight);
      const cyanLight = new T.PointLight(0x22d3ee, 85, 55, 2);
      cyanLight.position.set(-8, 4.5, -2);
      scene.add(cyanLight);
      const magentaLight = new T.PointLight(0xd946ef, 78, 55, 2);
      magentaLight.position.set(8, 3.5, -7);
      scene.add(magentaLight);
      // Warm rim by the guard so the green uniform reads against the cold room.
      const warmLight = new T.PointLight(0xffd9a0, 42, 14, 2);
      warmLight.position.set(-0.4, 2.7, 2.8);
      scene.add(warmLight);

      /* --- floor & grid ------------------------------------------------ */
      const floor = new T.Mesh(
        tr(new T.PlaneGeometry(30, 46)),
        tm(new T.MeshStandardMaterial({ color: 0x070a16, metalness: 0.55, roughness: 0.45 })),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, 0, -3);
      scene.add(floor);

      const grid = new T.GridHelper(46, 46, 0x3a49d0, 0x18214a);
      grid.position.set(0, 0.02, -3);
      const gridMat = grid.material as THREE_NS.Material;
      gridMat.transparent = true;
      gridMat.opacity = 0.45;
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

      // Vertical light seams.
      const seamMat = tm(
        new T.MeshBasicMaterial({
          color: 0x3b49c8,
          transparent: true,
          opacity: 0.4,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const seamGeo = tr(new T.BoxGeometry(0.06, 6, 0.06));
      for (const side of [-1, 1]) {
        for (let z = 2; z >= -9; z -= 3.1) {
          const seam = new T.Mesh(seamGeo, seamMat);
          seam.position.set(side * 8.4, 3.6, z);
          scene.add(seam);
        }
      }

      // Holographic wall dashboards (abstract, no text).
      const dashBaseMat = tm(
        new T.MeshStandardMaterial({
          color: 0x0b1024,
          emissive: 0x141c44,
          emissiveIntensity: 0.45,
          metalness: 0.4,
          roughness: 0.5,
        }),
      );
      const dashBaseGeo = tr(new T.BoxGeometry(0.1, 2.9, 4.6));
      const dashGeo = tr(new T.PlaneGeometry(4.2, 2.5));
      const dashTints = [0x22d3ee, 0xd946ef];
      ([-1, 1] as const).forEach((side, si) => {
        const base = new T.Mesh(dashBaseGeo, dashBaseMat);
        base.position.set(side * 8.42, 3.8, -4.4);
        scene.add(base);
        const dashMat = tm(
          new T.MeshBasicMaterial({
            color: dashTints[si],
            transparent: true,
            opacity: 0.16,
            blending: T.AdditiveBlending,
            depthWrite: false,
          }),
        );
        const dash = new T.Mesh(dashGeo, dashMat);
        dash.position.set(side * 8.36, 3.8, -4.4);
        dash.rotation.y = -side * (Math.PI / 2);
        scene.add(dash);
      });

      /* --- ceiling light strips --------------------------------------- */
      const stripMat = tm(
        new T.MeshBasicMaterial({
          color: 0x8fa0ff,
          transparent: true,
          opacity: 0.65,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      for (const x of [-4.6, 0, 4.6]) {
        const strip = new T.Mesh(tr(new T.BoxGeometry(0.12, 0.06, 14)), stripMat);
        strip.position.set(x, 7.85, -4);
        scene.add(strip);
      }

      /* --- reception counter (backdrop) ------------------------------- */
      const deskBody = new T.Mesh(
        tr(new T.BoxGeometry(9.4, 1.02, 1.0)),
        tm(new T.MeshStandardMaterial({ color: 0x0a1024, metalness: 0.55, roughness: 0.45 })),
      );
      deskBody.position.set(0, 0.51, -7.4);
      scene.add(deskBody);
      const deskTop = new T.Mesh(
        tr(new T.BoxGeometry(9.8, 0.1, 1.2)),
        tm(
          new T.MeshStandardMaterial({
            color: 0x11162e,
            emissive: 0x2a34a0,
            emissiveIntensity: 0.5,
            metalness: 0.65,
            roughness: 0.3,
          }),
        ),
      );
      deskTop.position.set(0, 1.07, -7.4);
      scene.add(deskTop);

      /* --- back-wall emblem ------------------------------------------- */
      const coreGroup = new T.Group();
      coreGroup.position.set(0, 4.9, BACK_Z + 0.35);
      scene.add(coreGroup);
      const ringGeo = tr(new T.TorusGeometry(1.7, 0.05, 12, 150));
      const ringMat = tm(
        new T.MeshBasicMaterial({
          color: 0x818cf8,
          transparent: true,
          opacity: 0.8,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const coreRing = new T.Mesh(ringGeo, ringMat);
      coreGroup.add(coreRing);
      const coreRing2 = new T.Mesh(ringGeo, ringMat);
      coreRing2.rotation.x = Math.PI / 2.4;
      coreGroup.add(coreRing2);
      const coreGlowMat = tm(
        new T.MeshBasicMaterial({
          color: 0x6366f1,
          transparent: true,
          opacity: 0.35,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const coreGlow = new T.Mesh(tr(new T.SphereGeometry(0.85, 24, 24)), coreGlowMat);
      coreGroup.add(coreGlow);

      /* --- ceiling rings ---------------------------------------------- */
      for (let z = 1; z >= -8; z -= 3.2) {
        const ring = new T.Mesh(
          tr(new T.TorusGeometry(3.6, 0.03, 8, 120)),
          tm(
            new T.MeshBasicMaterial({
              color: 0x4f8bff,
              transparent: true,
              opacity: 0.28,
              blending: T.AdditiveBlending,
              depthWrite: false,
            }),
          ),
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, 6.4, z);
        scene.add(ring);
      }

      /* --- particles --------------------------------------------------- */
      const particleCount = narrow ? 480 : 1000;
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

      /* --- the guard --------------------------------------------------- */
      const guard = makeGuard(T, tm, tr);
      // The guard stands on the right of the room, facing left, and shoves the
      // login card in from that side.
      guard.root.position.set(narrow ? 0.44 : 4.3, 0, narrow ? 1.55 : 1.0);
      guard.root.rotation.y = narrow ? -1.12 : -1.38;
      guard.root.scale.setScalar(narrow ? 0.9 : 1.08);
      scene.add(guard.root);

      const guardShadow = new T.Mesh(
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
      guardShadow.rotation.x = -Math.PI / 2;
      guardShadow.position.set(guard.root.position.x + 0.15, 0.045, guard.root.position.z - 0.1);
      scene.add(guardShadow);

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
      let t0: number | null = null;
      let started = false;
      const camPos = new T.Vector3();
      const look = new T.Vector3();

      const tick = () => {
        raf = requestAnimationFrame(tick);
        const dt = Math.min(clock.getDelta(), 0.05);
        if (document.hidden) return;
        elapsed += dt;
        if (t0 === null) t0 = elapsed;
        const t = elapsed - t0;
        const time = elapsed;

        // Parallax.
        pointer.x += (raw.x - pointer.x) * Math.min(1, dt * 5);
        pointer.y += (raw.y - pointer.y) * Math.min(1, dt * 5);
        camPos.copy(camBase);
        camPos.x += pointer.x * 0.34;
        camPos.y += -pointer.y * 0.16;
        if (!reduceMotion) camPos.y += Math.sin(time * 0.5) * 0.02;
        camera.position.copy(camPos);
        look.copy(lookBase);
        look.x += pointer.x * 0.4;
        look.y += -pointer.y * 0.24;
        camera.lookAt(look);

        // Gesture timeline: shove → welcome → idle.
        const push = reduceMotion
          ? 0
          : smoothstep(0.4, 0.8, t) * (1 - smoothstep(1.0, 1.7, t));
        const welcome = reduceMotion ? 0.35 : smoothstep(1.5, 2.4, t);
        const breathe = reduceMotion ? 0 : Math.sin(time * 0.9) * 0.012;
        const idle = reduceMotion ? 0 : Math.sin(time * 1.05) * 0.012;
        const wave = reduceMotion ? 0 : Math.sin(time * 2.6) * 0.12 * welcome;

        guard.rightArm.rotation.x = -1.35 * push - 0.82 * welcome + wave;
        guard.rightArm.rotation.z = 0.32 * push + 0.44 * welcome;
        guard.leftArm.rotation.x = -1.35 * push - 0.12 * welcome;
        guard.leftArm.rotation.z = -0.34 * push - 0.04;
        guard.body.rotation.x = 0.16 * push + idle;
        guard.head.rotation.x = 0.08 * push - 0.05 * welcome;
        guard.root.position.y = breathe;

        // Ambience.
        particles.rotation.y += dt * 0.012;
        keyLight.intensity = 118 + Math.sin(time * 1.4) * 16;
        cyanLight.intensity = 76 + Math.sin(time * 1.1 + 1) * 15;
        coreGroup.rotation.z += dt * 0.16;
        coreRing2.rotation.z -= dt * 0.24;
        coreGlow.scale.setScalar(1 + Math.sin(time * 1.6) * 0.06);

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
