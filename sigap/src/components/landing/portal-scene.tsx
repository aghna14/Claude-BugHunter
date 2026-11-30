"use client";

import { useEffect, useRef } from "react";
import type * as THREE_NS from "three";
import { SERVICES } from "./services";

export type PortalPhase = "sealed" | "opening" | "inside";

type PortalSceneProps = {
  phase: PortalPhase;
  /** Index of the currently selected service (drives the 3D highlight). */
  selected: number | null;
  /** Index highlighted from the HTML controls (mirrors hover into 3D). */
  hover: number | null;
  onSelect: (index: number) => void;
  onHover: (index: number | null) => void;
  /** Called when the closed gate is clicked (acts as a shortcut for entry). */
  onEnter: () => void;
  className?: string;
};

/* ---------------------------------------------------------------- helpers */

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function withAlpha(hex: string, alpha: number) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, "$1$1") : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawIcon(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const s = size;

  if (id === "register") {
    roundRect(ctx, 0, 0, s * 0.62, s * 0.82, 10);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 0.16, s * 0.32);
    ctx.lineTo(s * 0.46, s * 0.32);
    ctx.moveTo(s * 0.16, s * 0.5);
    ctx.lineTo(s * 0.38, s * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s * 0.72, s * 0.74, s * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = "#080b17";
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 0.72, s * 0.62);
    ctx.lineTo(s * 0.72, s * 0.86);
    ctx.moveTo(s * 0.6, s * 0.74);
    ctx.lineTo(s * 0.84, s * 0.74);
    ctx.stroke();
  } else if (id === "login") {
    ctx.beginPath();
    ctx.arc(s * 0.3, s * 0.32, s * 0.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 0.44, s * 0.45);
    ctx.lineTo(s * 0.84, s * 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 0.72, s * 0.73);
    ctx.lineTo(s * 0.62, s * 0.83);
    ctx.moveTo(s * 0.8, s * 0.81);
    ctx.lineTo(s * 0.7, s * 0.91);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.05);
    ctx.lineTo(s * 0.88, s * 0.2);
    ctx.lineTo(s * 0.88, s * 0.5);
    ctx.quadraticCurveTo(s * 0.88, s * 0.8, s * 0.5, s * 0.95);
    ctx.quadraticCurveTo(s * 0.12, s * 0.8, s * 0.12, s * 0.5);
    ctx.lineTo(s * 0.12, s * 0.2);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 0.32, s * 0.5);
    ctx.lineTo(s * 0.45, s * 0.64);
    ctx.lineTo(s * 0.68, s * 0.38);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWrapped(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
) {
  const words = text.split(" ");
  let line = "";
  let lineNo = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      if (lineNo === maxLines - 1) {
        ctx.fillText(`${line}…`, x, y);
        return;
      }
      ctx.fillText(line, x, y);
      line = words[i];
      lineNo += 1;
      y += lineHeight;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, y);
}

function makePanelTexture(T: typeof import("three"), index: number) {
  const service = SERVICES[index];
  const W = 700;
  const H = 900;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const canvas = document.createElement("canvas");
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new T.CanvasTexture(canvas);
  ctx.scale(dpr, dpr);

  // Card surface
  roundRect(ctx, 26, 26, W - 52, H - 52, 36);
  const fill = ctx.createLinearGradient(0, 0, 0, H);
  fill.addColorStop(0, "rgba(16,21,44,0.96)");
  fill.addColorStop(1, "rgba(7,10,22,0.97)");
  ctx.fillStyle = fill;
  ctx.fill();

  // Neon border
  ctx.lineWidth = 3;
  ctx.strokeStyle = service.accentCss;
  ctx.shadowColor = service.accentCss;
  ctx.shadowBlur = 28;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Top accent bar
  ctx.save();
  roundRect(ctx, 64, 62, 150, 8, 4);
  ctx.fillStyle = service.accentCss;
  ctx.fill();
  ctx.restore();

  // Eyebrow
  ctx.fillStyle = service.accentCss;
  ctx.font = "700 28px system-ui, 'Segoe UI', sans-serif";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(service.eyebrow, 64, 118);

  // Large index watermark
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  ctx.font = "800 260px system-ui, 'Segoe UI', sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(String(index + 1).padStart(2, "0"), W - 70, 330);
  ctx.restore();

  // Icon
  drawIcon(ctx, service.id, 64, 158, 88, service.accentCss);

  // Title
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 68px system-ui, 'Segoe UI', sans-serif";
  drawWrapped(ctx, service.title, 64, 360, W - 128, 74, 2);

  // Divider
  const grad = ctx.createLinearGradient(64, 0, W - 64, 0);
  grad.addColorStop(0, withAlpha(service.accentCss, 0.5));
  grad.addColorStop(1, "rgba(255,255,255,0.02)");
  ctx.strokeStyle = grad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 512);
  ctx.lineTo(W - 64, 512);
  ctx.stroke();

  // Subtitle
  ctx.fillStyle = "rgba(226,232,255,0.66)";
  ctx.font = "500 34px system-ui, 'Segoe UI', sans-serif";
  drawWrapped(ctx, service.sub, 64, 574, W - 128, 46, 3);

  // CTA pill
  roundRect(ctx, 64, H - 150, 328, 84, 42);
  ctx.fillStyle = withAlpha(service.accentCss, 0.14);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = withAlpha(service.accentCss, 0.7);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 30px system-ui, 'Segoe UI', sans-serif";
  ctx.fillText("PILIH", 104, H - 96);
  ctx.fillStyle = service.accentCss;
  ctx.font = "700 34px system-ui, 'Segoe UI', sans-serif";
  ctx.fillText("→", 208, H - 95);

  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function makeRadialTexture(T: typeof import("three"), color: string) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    );
    g.addColorStop(0, withAlpha(color, 0.9));
    g.addColorStop(0.42, withAlpha(color, 0.32));
    g.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

/** A low-poly security guard standing at the gate. Returned pivots animate
 *  his greeting (invite you in) and his bow (thank you on the way out). */
function makeGuard(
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

  // Legs + shoes stay planted on the root so the bow only bends the torso.
  const legGeo = tr(new T.CylinderGeometry(0.085, 0.1, 0.8, 12));
  const shoeGeo = tr(new T.BoxGeometry(0.17, 0.09, 0.28));
  for (const s of [-1, 1]) {
    const leg = new T.Mesh(legGeo, pantsMat);
    leg.position.set(s * 0.11, 0.42, 0);
    root.add(leg);
    const shoe = new T.Mesh(shoeGeo, darkMat);
    shoe.position.set(s * 0.11, 0.05, 0.05);
    root.add(shoe);
  }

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

  return { root, body, leftArm, rightArm, head };
}

/* -------------------------------------------------------------- component */

export function PortalScene({
  phase,
  selected,
  hover,
  onSelect,
  onHover,
  onEnter,
  className,
}: PortalSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const live = useRef({ phase, selected, hover, onSelect, onHover, onEnter });
  live.current.phase = phase;
  live.current.selected = selected;
  live.current.hover = hover;
  live.current.onSelect = onSelect;
  live.current.onHover = onHover;
  live.current.onEnter = onEnter;

  useEffect(() => {
    let disposed = false;
    let raf = 0;
    let openP = 0;
    const cleanups: Array<() => void> = [];

    const pointer = { x: 0, y: 0 }; // smoothed NDC
    const raw = { x: 0, y: 0 }; // target NDC

    const boot = async () => {
      const T = await import("three");
      if (disposed) return;
      const el = mountRef.current;
      if (!el) return;

      let width = el.clientWidth || 900;
      let height = el.clientHeight || 640;
      const narrow = width < 760;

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
      canvas.style.touchAction = "pan-y";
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
      scene.fog = new T.FogExp2(0x05060d, 0.03);

      const camera = new T.PerspectiveCamera(narrow ? 68 : 48, width / height, 0.1, 220);

      /* --- layout constants ------------------------------------------- */
      const DOOR_Z = 3.2;
      const BACK_Z = -12.6;
      const CORE_Z = BACK_Z + 0.4;
      const panelX = narrow ? [-1.42, 0, 1.42] : [-2.6, 0, 2.6];
      const panelY = narrow ? 1.55 : 2.32;
      const panelZ = narrow ? -5.4 : -6.4;
      const panelRotY = narrow ? [0.4, 0, -0.4] : [0.26, 0, -0.26];
      const panelScale = narrow ? 0.63 : 0.9;

      const sealedPos = new T.Vector3(0, 1.75, 14);
      const insidePos = narrow ? new T.Vector3(0, 1.72, 1.9) : new T.Vector3(0, 1.72, 0.6);
      const sealedLook = new T.Vector3(0, 2.0, DOOR_Z - 0.4);
      const insideLook = new T.Vector3(0, panelY - 0.15, panelZ);
      camera.position.copy(sealedPos);
      camera.lookAt(sealedLook);

      /* --- lights ------------------------------------------------------ */
      scene.add(new T.AmbientLight(0x33406e, 1.05));
      scene.add(new T.HemisphereLight(0x6d7bff, 0x04060e, 0.55));
      const keyLight = new T.PointLight(0x8b93ff, 130, 70, 2);
      keyLight.position.set(0, 6, 9);
      scene.add(keyLight);
      const cyanLight = new T.PointLight(0x22d3ee, 90, 55, 2);
      cyanLight.position.set(-8, 4.5, -3);
      scene.add(cyanLight);
      const magentaLight = new T.PointLight(0xd946ef, 80, 55, 2);
      magentaLight.position.set(8, 3.5, -9);
      scene.add(magentaLight);
      const coreLight = new T.PointLight(0x6366f1, 120, 60, 2);
      coreLight.position.set(0, 3, CORE_Z + 3);
      scene.add(coreLight);

      /* --- floor & grid ------------------------------------------------ */
      const floorGeo = tr(new T.PlaneGeometry(28, 44));
      const floorMat = tm(
        new T.MeshStandardMaterial({
          color: 0x070a16,
          metalness: 0.55,
          roughness: 0.45,
        }),
      );
      const floor = new T.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, 0, -1);
      scene.add(floor);

      const grid = new T.GridHelper(44, 44, 0x3a49d0, 0x18214a);
      grid.position.set(0, 0.02, -1);
      const gridMat = grid.material as THREE_NS.Material;
      gridMat.transparent = true;
      gridMat.opacity = 0.5;
      gridMat.depthWrite = false;
      tr(grid.geometry);
      tm(gridMat);
      scene.add(grid);

      /* --- office shell: side walls, back wall, ceiling --------------- */
      const wallMat = tm(
        new T.MeshStandardMaterial({
          color: 0x0a0f22,
          metalness: 0.35,
          roughness: 0.72,
        }),
      );
      const sideWallGeo = tr(new T.BoxGeometry(0.3, 7.4, 17.5));
      for (const side of [-1, 1]) {
        const wall = new T.Mesh(sideWallGeo, wallMat);
        wall.position.set(side * 7.95, 3.7, -4.6);
        scene.add(wall);
      }
      const backWall = new T.Mesh(tr(new T.BoxGeometry(16.2, 7.4, 0.3)), wallMat);
      backWall.position.set(0, 3.7, BACK_Z);
      scene.add(backWall);
      const ceiling = new T.Mesh(tr(new T.BoxGeometry(16.2, 0.3, 17.5)), wallMat);
      ceiling.position.set(0, 7.4, -4.6);
      scene.add(ceiling);

      // Vertical light seams along the walls
      const wallSeamMat = tm(
        new T.MeshBasicMaterial({
          color: 0x3b49c8,
          transparent: true,
          opacity: 0.45,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const wallSeamGeo = tr(new T.BoxGeometry(0.06, 5.6, 0.06));
      for (const side of [-1, 1]) {
        for (let z = 1; z >= -11; z -= 3.1) {
          const seam = new T.Mesh(wallSeamGeo, wallSeamMat);
          seam.position.set(side * 7.76, 3.3, z);
          scene.add(seam);
        }
      }

      // Holographic dashboards mounted on the side walls (abstract, no text)
      const screenBaseMat = tm(
        new T.MeshStandardMaterial({
          color: 0x0b1024,
          emissive: 0x141c44,
          emissiveIntensity: 0.45,
          metalness: 0.4,
          roughness: 0.5,
        }),
      );
      const screenBaseGeo = tr(new T.BoxGeometry(0.1, 2.9, 4.8));
      const screenGeo = tr(new T.PlaneGeometry(4.4, 2.5));
      const screenTints = [0x22d3ee, 0xd946ef];
      ([-1, 1] as const).forEach((side, si) => {
        const base = new T.Mesh(screenBaseGeo, screenBaseMat);
        base.position.set(side * 7.78, 3.7, -4.6);
        scene.add(base);
        const screenMat = tm(
          new T.MeshBasicMaterial({
            color: screenTints[si],
            transparent: true,
            opacity: 0.16,
            blending: T.AdditiveBlending,
            depthWrite: false,
          }),
        );
        const screen = new T.Mesh(screenGeo, screenMat);
        screen.position.set(side * 7.72, 3.7, -4.6);
        screen.rotation.y = -side * (Math.PI / 2);
        scene.add(screen);
        // Scan lines across each dashboard
        const lineMat = tm(
          new T.MeshBasicMaterial({
            color: screenTints[si],
            transparent: true,
            opacity: 0.32,
            blending: T.AdditiveBlending,
            depthWrite: false,
          }),
        );
        for (let li = 0; li < 5; li++) {
          const line = new T.Mesh(tr(new T.BoxGeometry(0.04, 0.05, 3.8)), lineMat);
          line.position.set(side * 7.7, 4.6 - li * 0.42, -4.6);
          scene.add(line);
        }
      });

      /* --- ceiling light strips --------------------------------------- */
      const ceilStripMat = tm(
        new T.MeshBasicMaterial({
          color: 0x8fa0ff,
          transparent: true,
          opacity: 0.7,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      for (const x of [-4.4, 0, 4.4]) {
        const strip = new T.Mesh(tr(new T.BoxGeometry(0.12, 0.06, 12.5)), ceilStripMat);
        strip.position.set(x, 7.2, -4.4);
        scene.add(strip);
      }

      /* --- reception counter ------------------------------------------ */
      const deskBodyMat = tm(
        new T.MeshStandardMaterial({
          color: 0x0a1024,
          metalness: 0.55,
          roughness: 0.45,
        }),
      );
      const deskTopMat = tm(
        new T.MeshStandardMaterial({
          color: 0x11162e,
          emissive: 0x2a34a0,
          emissiveIntensity: 0.5,
          metalness: 0.65,
          roughness: 0.3,
        }),
      );
      const deskBody = new T.Mesh(tr(new T.BoxGeometry(9.4, 1.02, 1.0)), deskBodyMat);
      deskBody.position.set(0, 0.51, -10.5);
      scene.add(deskBody);
      const deskTop = new T.Mesh(tr(new T.BoxGeometry(9.8, 0.1, 1.2)), deskTopMat);
      deskTop.position.set(0, 1.07, -10.5);
      scene.add(deskTop);
      const deskEdge = new T.Mesh(
        tr(new T.BoxGeometry(9.5, 0.04, 0.04)),
        tm(
          new T.MeshBasicMaterial({
            color: 0x6370ff,
            transparent: true,
            opacity: 0.85,
            blending: T.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );
      deskEdge.position.set(0, 1.07, -9.9);
      scene.add(deskEdge);

      // Soft glow under the counter
      const deskGlow = new T.Mesh(
        tr(new T.PlaneGeometry(11, 4)),
        tm(
          new T.MeshBasicMaterial({
            map: makeRadialTexture(T, "#6366f1"),
            transparent: true,
            opacity: 0.22,
            blending: T.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );
      deskGlow.rotation.x = -Math.PI / 2;
      deskGlow.position.set(0, 0.04, -10.3);
      scene.add(deskGlow);

      /* --- back-wall emblem (the LINMAS seal) ------------------------- */
      const coreGroup = new T.Group();
      coreGroup.position.set(0, 4.7, CORE_Z);
      scene.add(coreGroup);
      const coreRingGeo = tr(new T.TorusGeometry(1.75, 0.05, 12, 160));
      const coreRingMat = tm(
        new T.MeshBasicMaterial({
          color: 0x818cf8,
          transparent: true,
          opacity: 0.85,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const coreRing = new T.Mesh(coreRingGeo, coreRingMat);
      coreGroup.add(coreRing);
      const coreRing2 = new T.Mesh(coreRingGeo, coreRingMat);
      coreRing2.rotation.x = Math.PI / 2.4;
      coreGroup.add(coreRing2);
      const coreGlowGeo = tr(new T.SphereGeometry(0.9, 24, 24));
      const coreGlowMat = tm(
        new T.MeshBasicMaterial({
          color: 0x6366f1,
          transparent: true,
          opacity: 0.35,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const coreGlow = new T.Mesh(coreGlowGeo, coreGlowMat);
      coreGroup.add(coreGlow);
      const beamGeo = tr(new T.CylinderGeometry(0.045, 0.045, 6.5, 12, 1, true));
      const beamMat = tm(
        new T.MeshBasicMaterial({
          color: 0x818cf8,
          transparent: true,
          opacity: 0.16,
          blending: T.AdditiveBlending,
          depthWrite: false,
          side: T.DoubleSide,
        }),
      );
      const beam = new T.Mesh(beamGeo, beamMat);
      beam.position.set(0, 3.8, CORE_Z + 0.1);
      scene.add(beam);

      /* --- ceiling rings ---------------------------------------------- */
      for (let z = -2; z >= -10; z -= 3.2) {
        const ringGeo = tr(new T.TorusGeometry(3.4, 0.03, 8, 120));
        const ringMat = tm(
          new T.MeshBasicMaterial({
            color: 0x4f8bff,
            transparent: true,
            opacity: 0.3,
            blending: T.AdditiveBlending,
            depthWrite: false,
          }),
        );
        const ring = new T.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, 6.1, z);
        scene.add(ring);
      }

      /* --- gate frame -------------------------------------------------- */
      const frameMat = tm(
        new T.MeshStandardMaterial({
          color: 0x0c1226,
          emissive: 0x2c3470,
          emissiveIntensity: 0.4,
          metalness: 0.7,
          roughness: 0.3,
        }),
      );
      const postGeo = tr(new T.BoxGeometry(0.42, 5.6, 0.55));
      const leftPost = new T.Mesh(postGeo, frameMat);
      leftPost.position.set(-3.35, 2.8, DOOR_Z);
      scene.add(leftPost);
      const rightPost = new T.Mesh(postGeo, frameMat);
      rightPost.position.set(3.35, 2.8, DOOR_Z);
      scene.add(rightPost);
      const lintelGeo = tr(new T.BoxGeometry(7.1, 0.46, 0.55));
      const lintel = new T.Mesh(lintelGeo, frameMat);
      lintel.position.set(0, 5.5, DOOR_Z);
      scene.add(lintel);

      // Emissive frame edges
      const edgeMat = tm(
        new T.MeshBasicMaterial({
          color: 0x5966ff,
          transparent: true,
          opacity: 0.55,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const edgeGeo = tr(new T.BoxGeometry(0.08, 5.4, 0.08));
      for (const x of [-3.05, 3.05]) {
        const e = new T.Mesh(edgeGeo, edgeMat);
        e.position.set(x, 2.75, DOOR_Z + 0.05);
        scene.add(e);
      }

      /* --- door leaves ------------------------------------------------- */
      const leafMat = tm(
        new T.MeshStandardMaterial({
          color: 0x0b1330,
          emissive: 0x1c2550,
          emissiveIntensity: 0.3,
          metalness: 0.8,
          roughness: 0.3,
        }),
      );
      const leafGeo = tr(new T.BoxGeometry(3.0, 5.2, 0.18));
      const handleGeo = tr(new T.BoxGeometry(0.09, 0.62, 0.12));
      const handleMat = tm(
        new T.MeshBasicMaterial({ color: 0x9aa6ff }),
      );
      const insetGeo = tr(new T.PlaneGeometry(2.2, 3.6));
      const insetMat = tm(
        new T.MeshBasicMaterial({
          color: 0x1a2450,
          transparent: true,
          opacity: 0.5,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );

      const leftPivot = new T.Group();
      leftPivot.position.set(-3.0, 2.75, DOOR_Z);
      scene.add(leftPivot);
      const leftLeaf = new T.Mesh(leafGeo, leafMat);
      leftLeaf.position.set(1.5, 0, 0);
      leftPivot.add(leftLeaf);
      const leftInset = new T.Mesh(insetGeo, insetMat);
      leftInset.position.set(1.5, 0.1, 0.12);
      leftPivot.add(leftInset);
      const leftHandle = new T.Mesh(handleGeo, handleMat);
      leftHandle.position.set(2.6, -0.2, 0.16);
      leftPivot.add(leftHandle);

      const rightPivot = new T.Group();
      rightPivot.position.set(3.0, 2.75, DOOR_Z);
      scene.add(rightPivot);
      const rightLeaf = new T.Mesh(leafGeo, leafMat);
      rightLeaf.position.set(-1.5, 0, 0);
      rightPivot.add(rightLeaf);
      const rightInset = new T.Mesh(insetGeo, insetMat);
      rightInset.position.set(-1.5, 0.1, 0.12);
      rightPivot.add(rightInset);
      const rightHandle = new T.Mesh(handleGeo, handleMat);
      rightHandle.position.set(-2.6, -0.2, 0.16);
      rightPivot.add(rightHandle);

      // Glowing seam that disappears as the doors open
      const seamGeo = tr(new T.PlaneGeometry(0.14, 5.1));
      const seamMat = tm(
        new T.MeshBasicMaterial({
          color: 0x8fe9ff,
          transparent: true,
          opacity: 0.9,
          blending: T.AdditiveBlending,
          depthWrite: false,
          side: T.DoubleSide,
        }),
      );
      const seam = new T.Mesh(seamGeo, seamMat);
      seam.position.set(0, 2.75, DOOR_Z + 0.12);
      scene.add(seam);

      // Light pool spilling onto the floor when the gate opens
      const poolTex = makeRadialTexture(T, "#22d3ee");
      const poolMat = tm(
        new T.MeshBasicMaterial({
          map: poolTex,
          transparent: true,
          opacity: 0,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const pool = new T.Mesh(tr(new T.PlaneGeometry(12, 16)), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(0, 0.03, DOOR_Z - 4);
      scene.add(pool);

      /* --- security guard at the gate ---------------------------------- */
      const guard = makeGuard(T, tm, tr);
      guard.root.position.set(narrow ? -1.62 : -2.5, 0, DOOR_Z + 1.5);
      guard.root.rotation.y = 0.22; // faces the visitor
      guard.root.scale.setScalar(narrow ? 1.02 : 1.14);
      scene.add(guard.root);

      const guardShadow = new T.Mesh(
        tr(new T.PlaneGeometry(1.6, 1.6)),
        tm(
          new T.MeshBasicMaterial({
            map: makeRadialTexture(T, "#000000"),
            transparent: true,
            opacity: 0.55,
            depthWrite: false,
          }),
        ),
      );
      guardShadow.rotation.x = -Math.PI / 2;
      guardShadow.position.set(guard.root.position.x + 0.2, 0.045, DOOR_Z + 1.35);
      scene.add(guardShadow);

      // Greeting state: invite on the way in, thanks on the way out.
      let invite = 0;
      let thanks = 0;
      let hasOpened = false;
      let prevOpenP = 0;

      /* --- holographic service panels ---------------------------------- */
      type Panel = {
        group: THREE_NS.Group;
        cardMat: THREE_NS.MeshBasicMaterial;
        glowMat: THREE_NS.MeshBasicMaterial;
        baseY: number;
        baseZ: number;
        baseRotY: number;
      };
      const panels: Panel[] = [];
      const hitMeshes: THREE_NS.Mesh[] = [];
      const cardW = 2.15;
      const cardH = cardW / (700 / 900);
      const panelGeo = tr(new T.PlaneGeometry(cardW, cardH));

      for (let i = 0; i < SERVICES.length; i++) {
        const service = SERVICES[i];
        const texture = makePanelTexture(T, i);
        const cardMat = tm(
          new T.MeshBasicMaterial({
            map: texture,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            toneMapped: false,
            side: T.DoubleSide,
          }),
        );
        const card = new T.Mesh(panelGeo, cardMat);
        card.userData.index = i;

        const glowTex = makeRadialTexture(T, service.accentCss);
        const glowMat = tm(
          new T.MeshBasicMaterial({
            map: glowTex,
            transparent: true,
            opacity: 0,
            blending: T.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          }),
        );
        const glow = new T.Mesh(
          tr(new T.PlaneGeometry(cardW * 1.7, cardH * 1.55)),
          glowMat,
        );
        glow.position.z = -0.04;

        const group = new T.Group();
        group.position.set(panelX[i], panelY, panelZ + (i === 1 ? 0.45 : 0));
        group.rotation.y = panelRotY[i];
        group.scale.setScalar(panelScale);
        group.add(glow);
        group.add(card);
        scene.add(group);

        panels.push({
          group,
          cardMat,
          glowMat,
          baseY: group.position.y,
          baseZ: group.position.z,
          baseRotY: group.rotation.y,
        });
        hitMeshes.push(card);
      }

      /* --- particles --------------------------------------------------- */
      const particleCount = narrow ? 520 : 1100;
      const particlePos = new Float32Array(particleCount * 3);
      for (let i = 0; i < particleCount; i++) {
        particlePos[i * 3] = (Math.random() - 0.5) * 30;
        particlePos[i * 3 + 1] = Math.random() * 9;
        particlePos[i * 3 + 2] = 12 - Math.random() * 40;
      }
      const particleGeo = tr(new T.BufferGeometry());
      particleGeo.setAttribute("position", new T.BufferAttribute(particlePos, 3));
      const particleMat = tm(
        new T.PointsMaterial({
          color: 0x9fb0ff,
          size: 0.045,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          blending: T.AdditiveBlending,
          sizeAttenuation: true,
        }),
      );
      const particles = new T.Points(particleGeo, particleMat);
      scene.add(particles);

      /* --- interaction ------------------------------------------------- */
      const raycaster = new T.Raycaster();
      const ndc = new T.Vector2();
      let rayHover: number | null = null;
      let lastHover: number | null = null;
      const reduceMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const openDuration = reduceMotion ? 0.4 : 2.8;

      const setPointerFromEvent = (clientX: number, clientY: number) => {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        raw.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        raw.y = -(((clientY - rect.top) / rect.height) * 2 - 1);
      };

      const onPointerMove = (event: PointerEvent) => {
        setPointerFromEvent(event.clientX, event.clientY);
      };
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      cleanups.push(() => window.removeEventListener("pointermove", onPointerMove));

      const onClick = (event: MouseEvent) => {
        if (live.current.phase === "sealed") {
          live.current.onEnter();
          return;
        }
        if (live.current.phase !== "inside" || openP < 0.92) return;
        setPointerFromEvent(event.clientX, event.clientY);
        ndc.set(raw.x, raw.y);
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(hitMeshes, false);
        if (hits.length > 0) {
          const idx = hits[0].object.userData.index as number;
          live.current.onSelect(idx);
        }
      };
      canvas.addEventListener("click", onClick);
      cleanups.push(() => canvas.removeEventListener("click", onClick));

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
      const camPos = new T.Vector3();
      const look = new T.Vector3();

      const tick = () => {
        raf = requestAnimationFrame(tick);
        const dt = Math.min(clock.getDelta(), 0.05);
        if (document.hidden) return;
        elapsed += dt;
        const time = elapsed;

        // Ease the door/camera progress toward the phase target.
        const target = live.current.phase === "sealed" ? 0 : 1;
        const step = dt / openDuration;
        if (openP < target) openP = Math.min(target, openP + step);
        else if (openP > target) openP = Math.max(target, openP - step);

        // Smooth pointer for parallax.
        pointer.x += (raw.x - pointer.x) * Math.min(1, dt * 6);
        pointer.y += (raw.y - pointer.y) * Math.min(1, dt * 6);

        const e = easeInOutCubic(openP);

        // Camera dolly from outside the gate into the room.
        camPos.copy(sealedPos).lerp(insidePos, e);
        camPos.x += pointer.x * (0.28 + e * 0.5);
        camPos.y += -pointer.y * (0.16 + e * 0.14);
        if (!reduceMotion) camPos.y += Math.sin(time * 0.6) * 0.03;
        camera.position.copy(camPos);

        look.copy(sealedLook).lerp(insideLook, e);
        look.x += pointer.x * 0.7 * (0.35 + e * 0.65);
        look.y += -pointer.y * 0.4 * (0.35 + e * 0.65);
        camera.lookAt(look);

        // Doors open (slightly faster than the camera moves).
        const doorT = easeOutCubic(clamp01(openP / 0.72));
        const openAngle = doorT * (Math.PI * 0.62);
        leftPivot.rotation.y = openAngle;
        rightPivot.rotation.y = -openAngle;
        seamMat.opacity = (1 - clamp01(openP / 0.55)) * 0.9;
        poolMat.opacity = smoothstep(0.15, 0.9, openP) * 0.55;

        // Focal core life.
        coreGroup.rotation.z += dt * 0.18 * (0.4 + e);
        coreRing2.rotation.z -= dt * 0.26 * (0.4 + e);
        const pulse = 1 + Math.sin(time * 1.6) * 0.06;
        coreGlow.scale.setScalar(pulse);
        coreGlowMat.opacity = 0.28 + Math.sin(time * 1.6) * 0.08;

        // Panel reveal + hover/selection emphasis.
        const reveal = smoothstep(0.52, 0.95, openP);
        const sel = live.current.selected;

        // Raycast hover (only once the room is visible).
        if (live.current.phase === "inside" && reveal > 0.9) {
          ndc.set(raw.x, raw.y);
          raycaster.setFromCamera(ndc, camera);
          const hits = raycaster.intersectObjects(hitMeshes, false);
          rayHover = hits.length > 0 ? (hits[0].object.userData.index as number) : null;
        } else {
          rayHover = null;
        }
        const hovered = rayHover != null ? rayHover : live.current.hover;
        if (hovered !== lastHover) {
          lastHover = hovered;
          live.current.onHover(hovered);
        }

        for (let i = 0; i < panels.length; i++) {
          const p = panels[i];
          const emphasis = sel === i ? 1 : hovered === i ? 0.62 : 0;
          const bob = reduceMotion ? 0 : Math.sin(time * 1.15 + i * 1.1) * 0.055;
          p.group.position.y = p.baseY + bob * reveal;
          p.group.position.z = p.baseZ + emphasis * 0.55 * reveal;
          p.group.rotation.y =
            p.baseRotY + (reduceMotion ? 0 : Math.sin(time * 0.7 + i) * 0.03);
          const scale = panelScale * (1 + emphasis * 0.07) * (0.92 + reveal * 0.08);
          p.group.scale.setScalar(scale);
          p.cardMat.opacity = reveal;
          p.glowMat.opacity = (0.28 + emphasis * 0.5) * reveal;
        }

        // Ambience.
        particles.rotation.y += dt * 0.012;
        keyLight.intensity = 118 + Math.sin(time * 1.4) * 18;
        cyanLight.intensity = 80 + Math.sin(time * 1.1 + 1) * 16;

        // Cursor affordance.
        canvas.style.cursor =
          live.current.phase === "inside" && rayHover != null ? "pointer" : "default";

        // Guard greeting: invite you in while opening, bow thanks while closing.
        const closingNow = openP < prevOpenP - 1e-5;
        if (openP > 0.85) hasOpened = true;
        const inviteTarget = !closingNow && openP > 0.14 ? 1 : 0;
        const thanksTarget = closingNow && hasOpened ? 1 : 0;
        invite += (inviteTarget - invite) * Math.min(1, dt * 5);
        thanks += (thanksTarget - thanks) * Math.min(1, dt * 4);
        if (openP < 0.02) hasOpened = false;
        prevOpenP = openP;

        const idle = reduceMotion ? 0 : Math.sin(time * 1.05) * 0.012;
        const wave = Math.sin(time * 3.4) * 0.14 * invite;
        // Right arm sweeps up and out to welcome, folds in to bow.
        guard.rightArm.rotation.x = -1.18 * invite - 0.34 * thanks + wave;
        guard.rightArm.rotation.z = 0.34 * invite + 0.05 * thanks;
        // Left arm relaxes, comes forward with the bow.
        guard.leftArm.rotation.x = -0.42 * thanks;
        guard.leftArm.rotation.z = -0.12;
        // Polite bow toward the visitor, plus a light breathing bob.
        guard.body.rotation.x = 0.24 * thanks + idle;
        guard.root.position.y = reduceMotion ? 0 : Math.sin(time * 0.9) * 0.012;
        guard.head.rotation.x = -0.14 * invite + (reduceMotion ? 0 : Math.sin(time * 4) * 0.05 * thanks);

        webgl.render(scene, camera);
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