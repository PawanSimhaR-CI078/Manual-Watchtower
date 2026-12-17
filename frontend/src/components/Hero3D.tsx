import { type ReactNode, useEffect, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, Icosahedron, TorusKnot } from "@react-three/drei";
import type { Group } from "three";

/**
 * Tilts its children toward the cursor. Tracks pointermove on the window
 * because the canvas itself is pointer-events-none (the hero buttons stay clickable).
 */
function CursorRig({ children }: { children: ReactNode }) {
  const group = useRef<Group>(null);
  const target = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      target.current = {
        x: (e.clientX / window.innerWidth) * 2 - 1,
        y: (e.clientY / window.innerHeight) * 2 - 1,
      };
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  useFrame((_, delta) => {
    if (!group.current) return;
    const k = Math.min(1, delta * 3);
    group.current.rotation.y += (target.current.x * 0.5 - group.current.rotation.y) * k;
    group.current.rotation.x += (-target.current.y * 0.3 - group.current.rotation.x) * k;
  });

  return <group ref={group}>{children}</group>;
}

/**
 * Ambient 3D layer for the landing hero. Lazy-loaded; the landing looks
 * complete without it (see the static glow fallback in LandingPage).
 */
export function Hero3D() {
  return (
    <div className="pointer-events-none absolute inset-0 opacity-60 dark:opacity-50" aria-hidden>
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 0, 6], fov: 45 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      >
        <ambientLight intensity={0.7} />
        <directionalLight position={[4, 5, 6]} intensity={1.4} color="#c7d2fe" />
        <directionalLight position={[-5, -3, 2]} intensity={0.8} color="#fcd34d" />
        <CursorRig>
          <Float speed={1.3} rotationIntensity={0.7} floatIntensity={0.9}>
            <TorusKnot
              args={[1.05, 0.32, 200, 32]}
              position={[2.5, 0.1, 0]}
              rotation={[0.4, 0, 0.2]}
            >
              <meshStandardMaterial color="#6366f1" roughness={0.25} metalness={0.7} />
            </TorusKnot>
          </Float>
          <Float speed={1} rotationIntensity={0.5} floatIntensity={0.7}>
            <Icosahedron args={[0.55, 0]} position={[-2.7, -1.2, -1]}>
              <meshStandardMaterial color="#f59e0b" wireframe />
            </Icosahedron>
          </Float>
          <Float speed={1.6} rotationIntensity={0.9} floatIntensity={0.6}>
            <Icosahedron args={[0.28, 0]} position={[-2.2, 1.6, -0.5]}>
              <meshStandardMaterial color="#818cf8" roughness={0.2} metalness={0.5} />
            </Icosahedron>
          </Float>
        </CursorRig>
      </Canvas>
    </div>
  );
}
