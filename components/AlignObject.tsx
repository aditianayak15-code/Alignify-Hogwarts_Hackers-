"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The hero's 3D object: a faceted sphere cut in two.
 * Left half = the client (ember), right half = the builder (cobalt).
 * `progress` (0..1, from scroll) twists the halves back into line and closes the gap;
 * at 1 they lock and the seam between them lights up gold.
 *
 * three.js is loaded only on this page. Without WebGL a flat SVG version is shown instead.
 */
export default function AlignObject({ progressRef }: { progressRef: React.MutableRefObject<number> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [noGl, setNoGl] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let frame = 0;
    let cleanup = () => {};

    (async () => {
      const THREE = await import("three");
      if (disposed) return;

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
      } catch {
        setNoGl(true);
        return;
      }
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
      camera.position.set(0, 0, 8);

      /* light: warm key, an ember fill from the client side, a cobalt rim from the builder side */
      scene.add(new THREE.AmbientLight(0xffffff, 0.35));
      const key = new THREE.DirectionalLight(0xfff1dc, 2.4);
      key.position.set(2.5, 4, 6);
      scene.add(key);
      const emberLight = new THREE.PointLight(0xff5b23, 18, 14);
      emberLight.position.set(-4, 1.5, 3);
      scene.add(emberLight);
      const cobaltLight = new THREE.PointLight(0x3150ff, 22, 14);
      cobaltLight.position.set(4, -1.5, 3);
      scene.add(cobaltLight);

      const R = 1.45;
      const SEG_W = 12;
      const SEG_H = 9;

      /* A half sphere whose flat cut faces the other half (cut plane x = 0). */
      function makeHalf(side: -1 | 1, color: number) {
        const half = new THREE.Group();
        // three.js puts x = -cos(phi): phi in [π/2, 3π/2] is the x > 0 half, [-π/2, π/2] the x < 0 half
        const geo = new THREE.SphereGeometry(R, SEG_W, SEG_H, side < 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI);
        const mat = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.38,
          metalness: 0.22,
          flatShading: true,
          side: THREE.DoubleSide,
        });
        half.add(new THREE.Mesh(geo, mat));
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(geo, 1),
          new THREE.LineBasicMaterial({ color: 0xece6d8, transparent: true, opacity: 0.22 }),
        );
        half.add(edges);
        // the flat cut face: dark, with drafting rings
        const cap = new THREE.Mesh(
          new THREE.CircleGeometry(R * 0.995, SEG_W * 2),
          new THREE.MeshStandardMaterial({ color: 0x14161d, roughness: 0.9, side: THREE.DoubleSide }),
        );
        cap.rotation.y = Math.PI / 2;
        half.add(cap);
        for (const r of [0.35, 0.62, 0.88]) {
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(R * r - 0.006, R * r + 0.006, 64),
            new THREE.MeshBasicMaterial({ color: 0xece6d8, transparent: true, opacity: 0.18, side: THREE.DoubleSide }),
          );
          ring.rotation.y = Math.PI / 2;
          ring.position.x = side * 0.002;
          half.add(ring);
        }
        return { half, mat };
      }

      const group = new THREE.Group();
      scene.add(group);
      const client = makeHalf(-1, 0xff5b23);
      const builder = makeHalf(1, 0x3150ff);
      group.add(client.half, builder.half);

      /* the seam: lights up only when the halves meet */
      const seamMat = new THREE.MeshBasicMaterial({ color: 0xf2c94c, transparent: true, opacity: 0 });
      const seam = new THREE.Mesh(new THREE.TorusGeometry(R * 1.004, 0.018, 8, 120), seamMat);
      seam.rotation.y = Math.PI / 2;
      group.add(seam);
      const haloMat = new THREE.MeshBasicMaterial({ color: 0xf2c94c, transparent: true, opacity: 0, side: THREE.DoubleSide });
      const halo = new THREE.Mesh(new THREE.RingGeometry(R * 1.03, R * 1.28, 96), haloMat);
      halo.rotation.y = Math.PI / 2;
      group.add(halo);

      /* dust in the air, like light in a dark room */
      const count = 420;
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const r = 2.6 + Math.random() * 4.2;
        const t = Math.random() * Math.PI * 2;
        const u = Math.random() * 2 - 1;
        pos[i * 3] = r * Math.sqrt(1 - u * u) * Math.cos(t);
        pos[i * 3 + 1] = r * u * 0.7;
        pos[i * 3 + 2] = r * Math.sqrt(1 - u * u) * Math.sin(t) - 2;
      }
      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const dust = new THREE.Points(
        dustGeo,
        new THREE.PointsMaterial({ color: 0xece6d8, size: 0.022, transparent: true, opacity: 0.45, depthWrite: false }),
      );
      scene.add(dust);

      /* size to the box we sit in */
      function resize() {
        const box = canvas!.parentElement!.getBoundingClientRect();
        const w = Math.max(1, box.width);
        const h = Math.max(1, box.height);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        // keep the object fully in view on narrow screens
        camera.position.z = w / h < 0.8 ? 10.5 : 9.4;
        camera.updateProjectionMatrix();
      }
      const ro = new ResizeObserver(resize);
      ro.observe(canvas.parentElement!);
      resize();

      /* mouse tilt, eased */
      const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
      function onMove(e: PointerEvent) {
        mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.ty = (e.clientY / window.innerHeight) * 2 - 1;
      }
      window.addEventListener("pointermove", onMove, { passive: true });

      let visible = true;
      const io = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible && !frame) frame = requestAnimationFrame(tick);
      });
      io.observe(canvas);

      const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
      const clock = new THREE.Clock();
      let shown = 0; // smoothed progress

      function tick() {
        frame = 0;
        const t = clock.getElapsedTime();
        const target = reduce ? 1 : Math.min(1, Math.max(0, progressRef.current));
        shown += (target - shown) * (reduce ? 1 : 0.09);
        const e = ease(shown);
        const apart = 1 - e;

        // the halves slide in from the sides and untwist into line
        client.half.position.x = -apart * 0.82;
        builder.half.position.x = apart * 0.82;
        client.half.position.y = apart * 0.22;
        builder.half.position.y = -apart * 0.22;
        const spin = reduce ? 0.6 : t * 0.35;
        client.half.rotation.x = spin + apart * 1.6;
        builder.half.rotation.x = spin - apart * 1.1;
        client.half.rotation.z = apart * 0.28;
        builder.half.rotation.z = -apart * 0.22;

        // the seam lights only in the last stretch
        const lock = Math.min(1, Math.max(0, (shown - 0.9) / 0.1));
        seamMat.opacity = lock * (0.85 + 0.15 * Math.sin(t * 3));
        haloMat.opacity = lock * 0.05;
        seam.rotation.x = spin;
        halo.rotation.x = spin;

        mouse.x += (mouse.tx - mouse.x) * 0.05;
        mouse.y += (mouse.ty - mouse.y) * 0.05;
        group.rotation.y = mouse.x * 0.38 - 0.25;
        group.rotation.x = mouse.y * 0.22 + 0.08;
        group.position.y = reduce ? 0 : Math.sin(t * 0.8) * 0.06;
        dust.rotation.y = reduce ? 0 : t * 0.015;

        renderer.render(scene, camera);
        if (visible && !document.hidden && !reduce) frame = requestAnimationFrame(tick);
      }
      tick();
      if (reduce) {
        // one more frame once fonts and layout settle
        window.setTimeout(() => !disposed && tick(), 300);
      }
      const onVis = () => {
        if (!document.hidden && visible && !frame && !reduce) frame = requestAnimationFrame(tick);
      };
      document.addEventListener("visibilitychange", onVis);

      cleanup = () => {
        cancelAnimationFrame(frame);
        ro.disconnect();
        io.disconnect();
        window.removeEventListener("pointermove", onMove);
        document.removeEventListener("visibilitychange", onVis);
        scene.traverse((o) => {
          const m = o as import("three").Mesh;
          m.geometry?.dispose?.();
          const mat = m.material as import("three").Material | import("three").Material[] | undefined;
          if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
          else mat?.dispose?.();
        });
        renderer.dispose();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [progressRef]);

  if (noGl) {
    /* Flat fallback: two half discs that meet as you scroll (driven by the --p variable on the hero). */
    return (
      <svg className="align3d__fallback" viewBox="-160 -110 320 220" aria-hidden="true">
        <path className="align3d__half align3d__half--client" d="M -2 -90 A 90 90 0 0 0 -2 90 Z" fill="#ff5b23" />
        <path className="align3d__half align3d__half--builder" d="M 2 -90 A 90 90 0 0 1 2 90 Z" fill="#3150ff" />
        <line className="align3d__seam" x1="0" y1="-92" x2="0" y2="92" stroke="#f2c94c" strokeWidth="3" />
      </svg>
    );
  }
  return <canvas ref={canvasRef} className="align3d__canvas" aria-hidden="true" />;
}
