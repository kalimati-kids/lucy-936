'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { BOARD_NAME } from '@/lib/board-config';

/**
 * المكتب 3D — المكان اللي المشاريع ساكنة فيه (Three.js).
 *
 * ٣ أدوار شفافة، وأوضة لكل مشروع، وفي كل أوضة موظف مجسّم بشري متحرك
 * (idle / walk) من موديل CC0 على CDN عام. المصدر والترخيص في
 * LICENSE-MODELS.md في جذر الريبو.
 *
 * الأداء: على الشاشات الصغيرة بنحرّك ١٢ مجسم كحد أقصى والباقي ثابت،
 * وبنقلل دقة الرسم. الشاشة قراءة بس: مفيش أي كتابة من هنا.
 */

// الموديل بيتحمّل من نفس الدومين عبر وسيط /api/model (مفيش CORS)
const MODEL_URL = '/api/model';

type F = { v: string };
type Task = { id: string; title: F; status: F };
type Step = { id: string; name: F; status: F; tasks: Task[] };
type Project = { id: string; name: F; owner: F; status: F; steps: Step[]; archived?: boolean };

type Room = {
  id: string;
  name: string;
  staff: string;
  owner: string;
  state: string;
  steps: number;
  open: number;
  total: number;
};

const STAFF_NAMES = [
  'محمد', 'مصطفى', 'هالة', 'نور', 'سارة', 'كريم',
  'منى', 'طارق', 'ياسمين', 'عمرو', 'شيماء', 'حسام',
  'أمينة', 'خالد', 'دينا', 'رامي', 'سلمى', 'ياسر',
];

const TINTS = ['#63d6a4', '#7aa7ff', '#e6b64c', '#c98fb0', '#8fd0e6', '#c9a227', '#b0b7c9'];

const FLOOR_CAP = 6;
const SPOTS: Array<[number, number]> = [
  [-2.6, -1.6], [0, -1.6], [2.6, -1.6],
  [-2.6, 1.6], [0, 1.6], [2.6, 1.6],
];

export default function Office3D({
  onOpen,
}: {
  cosmos?: unknown;
  onOpen?: (id: string) => void;
} = {}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [sel, setSel] = useState('');
  const [fps, setFps] = useState(0);
  const [showFps, setShowFps] = useState(false);
  const [welcome, setWelcome] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setWelcome(false), 4200);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await fetch('/api/state', { cache: 'no-store' });
        if (!r.ok) throw new Error('state');
        const j = await r.json();
        const list: Project[] = Array.isArray(j?.state?.projects) ? j.state.projects : [];
        if (!alive) return;
        setRooms(
          list
            .filter((p) => !p.archived)
            .slice(0, 18)
            .map((p, idx) => {
              const tasks = (p.steps || []).flatMap((s) => s.tasks || []);
              const open = tasks.filter((t) => {
                const st = String(t?.status?.v || '');
                return st !== 'خلص' && st !== 'done' && st !== 'مقفول';
              }).length;
              return {
                id: p.id,
                name: String(p?.name?.v || 'مشروع'),
                staff: STAFF_NAMES[idx % STAFF_NAMES.length],
                owner: String(p?.owner?.v || ''),
                state: String(p?.status?.v || 'فاضي'),
                steps: (p.steps || []).length,
                open,
                total: tasks.length,
              };
            }),
        );
      } catch {
        if (alive) setErr('مش عارفة أجيب المشاريع.');
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const floors = useMemo(() => {
    const out: Room[][] = [];
    for (let i = 0; i < rooms.length; i += FLOOR_CAP) out.push(rooms.slice(i, i + FLOOR_CAP));
    while (out.length < 3) out.push([]);
    return out;
  }, [rooms]);

  const active = rooms.find((r) => r.id === sel) || null;

  useEffect(() => {
    const host = hostRef.current;
    if (!host || rooms.length === 0) return;

    let stop = false;
    let cleanup = () => {};

    (async () => {
      try {
        const THREE = await import('three');
        const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
        const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
        const { clone: cloneSkinned } = await import('three/examples/jsm/utils/SkeletonUtils.js');

        const narrow = host.clientWidth < 620;
        const renderer = new THREE.WebGLRenderer({ antialias: !narrow, alpha: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, narrow ? 1 : 1.6));
        renderer.setSize(host.clientWidth, host.clientHeight);
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        host.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        if (!narrow) scene.fog = new THREE.Fog(0x140c10, 26, 52);

        const camera = new THREE.PerspectiveCamera(42, host.clientWidth / host.clientHeight, 0.1, 200);
        camera.position.set(0, 13, 20);

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.minDistance = 14;
        controls.maxDistance = 46;
        controls.maxPolarAngle = Math.PI * 0.46;
        controls.target.set(0, 4, 0);
        controls.update();

        scene.add(new THREE.HemisphereLight(0xffe6cf, 0x22131a, 1.15));
        const key = new THREE.DirectionalLight(0xffd9b0, 1.5);
        key.position.set(8, 18, 10);
        scene.add(key);
        if (!narrow) {
          const rim = new THREE.DirectionalLight(0x6fd6c4, 0.7);
          rim.position.set(-10, 8, -8);
          scene.add(rim);
        }

        // الأدوار
        const slabGeo = new THREE.BoxGeometry(9.6, 0.28, 7.2);
        // مادة بسيطة بدل MeshPhysicalMaterial: الـtransmission بيفتح pass إضافي
        // في الرسم وياكل إطارات على الموبايل من غير فرق واضح في الشكل.
        const slabMat = new THREE.MeshStandardMaterial({
          color: 0x2f8c84,
          transparent: true,
          opacity: 0.45,
          roughness: 0.35,
          metalness: 0.05,
          depthWrite: false,
        });
        const floorY = [0.6, 5.2, 9.8];
        floorY.forEach((y) => {
          const slab = new THREE.Mesh(slabGeo, slabMat);
          slab.position.set(0, y, 0);
          scene.add(slab);
          const edge = new THREE.Mesh(
            new THREE.BoxGeometry(9.7, 0.06, 7.3),
            new THREE.MeshBasicMaterial({ color: 0x8ef0da, transparent: true, opacity: 0.28 }),
          );
          edge.position.set(0, y - 0.16, 0);
          scene.add(edge);
        });

        const tileGeo = new THREE.PlaneGeometry(2.3, 2.6);
        const deskGeo = new THREE.BoxGeometry(1.05, 0.1, 0.62);
        const legGeo = new THREE.BoxGeometry(0.07, 0.42, 0.07);
        const monGeo = new THREE.BoxGeometry(0.5, 0.32, 0.05);
        const rugGeo = new THREE.PlaneGeometry(1.15, 0.9);

        const pickables: Array<{ mesh: import('three').Object3D; id: string }> = [];
        const nameSprites: import('three').Sprite[] = [];

        const makeLabel = (text: string) => {
          const c = document.createElement('canvas');
          c.width = 256;
          c.height = 64;
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.fillStyle = 'rgba(16,10,14,0.82)';
            ctx.fillRect(0, 8, 256, 48);
            ctx.fillStyle = '#fff6ee';
            ctx.font = '600 26px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(text, 128, 34);
          }
          const tex = new THREE.CanvasTexture(c);
          tex.needsUpdate = true;
          const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
          const sp = new THREE.Sprite(mat);
          sp.scale.set(1.05, 0.26, 1);
          return sp;
        };

        floors.forEach((floorRooms, fi) => {
          floorRooms.forEach((room, ri) => {
            const [x, z] = SPOTS[ri] || [0, 0];
            const y = floorY[fi] + 0.16;

            const tile = new THREE.Mesh(tileGeo, new THREE.MeshStandardMaterial({ color: 0xe8e6ee, transparent: true, opacity: 0.14 }));
            tile.rotation.x = -Math.PI / 2;
            tile.position.set(x, y, z);
            scene.add(tile);

            const rug = new THREE.Mesh(rugGeo, new THREE.MeshStandardMaterial({ color: 0xd67a3e, roughness: 0.9 }));
            rug.rotation.x = -Math.PI / 2;
            rug.position.set(x - 0.35, y + 0.01, z + 0.45);
            scene.add(rug);

            const desk = new THREE.Mesh(deskGeo, new THREE.MeshStandardMaterial({ color: 0xf2eef4, roughness: 0.6 }));
            desk.position.set(x + 0.35, y + 0.45, z - 0.35);
            scene.add(desk);
            [-0.4, 0.4].forEach((dx) => {
              [-0.2, 0.2].forEach((dz) => {
                const leg = new THREE.Mesh(legGeo, new THREE.MeshStandardMaterial({ color: 0x9a93a3 }));
                leg.position.set(x + 0.35 + dx, y + 0.21, z - 0.35 + dz);
                scene.add(leg);
              });
            });
            const mon = new THREE.Mesh(monGeo, new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x2b5f86, emissiveIntensity: 0.8 }));
            mon.position.set(x + 0.35, y + 0.66, z - 0.5);
            scene.add(mon);

            const label = makeLabel(room.staff);
            label.position.set(x, y + 1.85, z);
            label.visible = true;
            scene.add(label);
            nameSprites.push(label);

            pickables.push({ mesh: tile, id: room.id });
            pickables.push({ mesh: desk, id: room.id });
          });
        });

        // المجسمات البشرية
        const loader = new GLTFLoader();
        type Loaded = { scene: import('three').Group; animations: import('three').AnimationClip[] };
        const gltf = await new Promise<Loaded>((res, rej) => {
          loader.load(MODEL_URL, (g) => res(g as unknown as Loaded), undefined, rej);
        });
        if (stop) {
          renderer.dispose();
          return;
        }
        const base = gltf.scene;
        const clips = gltf.animations || [];
        const idleClip = clips.find((c) => /idle/i.test(c.name)) || clips[0];
        const walkClip = clips.find((c) => /walk/i.test(c.name)) || clips[1] || idleClip;

        const mixers: import('three').AnimationMixer[] = [];
        const maxAnimated = narrow ? 4 : 12;
        let animated = 0;

        floors.forEach((floorRooms, fi) => {
          floorRooms.forEach((room, ri) => {
            const [x, z] = SPOTS[ri] || [0, 0];
            const y = floorY[fi] + 0.16;
            const person = cloneSkinned(base);
            // بنحسب طول الموديل الحقيقي (بعد تحديث المصفوفات) ونظبطه لطول بشري
            person.scale.setScalar(1);
            person.updateMatrixWorld(true);
            const bb = new THREE.Box3().setFromObject(person);
            const h = Math.max(0.001, bb.max.y - bb.min.y);
            const targetH = 1.05 + ((fi * 6 + ri) % 3) * 0.07;
            const k = Math.min(6, Math.max(0.02, targetH / h));
            person.scale.setScalar(k);
            person.updateMatrixWorld(true);
            const bb2 = new THREE.Box3().setFromObject(person);
            person.position.y = y - bb2.min.y;
            person.position.set(x - 0.2, y, z + 0.35);
            person.rotation.y = Math.PI;
            const tint = new THREE.Color(TINTS[(fi * 6 + ri) % TINTS.length]);
            person.traverse((o) => {
              const mesh = o as import('three').Mesh;
              if (mesh.isMesh && mesh.material) {
                const m = (mesh.material as import('three').MeshStandardMaterial).clone();
                m.color = m.color.clone().lerp(tint, 0.45);
                mesh.material = m;
              }
            });
            scene.add(person);

            if (animated < maxAnimated) {
              const mixer = new THREE.AnimationMixer(person);
              const clip = animated % 4 === 3 ? walkClip : idleClip;
              const action = mixer.clipAction(clip);
              action.play();
              mixer.timeScale = 0.85 + (animated % 5) * 0.06;
              mixers.push(mixer);
              animated += 1;
            }
          });
        });

        // تفاعل: ضغط على أوضة
        const ray = new THREE.Raycaster();
        const pointer = new THREE.Vector2();
        const onClick = (ev: PointerEvent) => {
          const rect = renderer.domElement.getBoundingClientRect();
          pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
          pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
          ray.setFromCamera(pointer, camera);
          const hits = ray.intersectObjects(pickables.map((p) => p.mesh), true);
          if (hits.length === 0) return;
          const found = pickables.find((p) => p.mesh === hits[0].object);
          if (found) setSel(found.id);
        };
        renderer.domElement.addEventListener('pointerup', onClick);

        // الكاميرا على مقاس الكانفس الحقيقي: بنحسب مسافة تخلي الشركة كلها جوه الإطار
        const fitCamera = () => {
          const box = new THREE.Box3().setFromObject(scene);
          if (box.isEmpty()) return;
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const maxSize = Math.max(size.x, size.y, size.z);
          const fovRad = (camera.fov * Math.PI) / 180;
          const distV = maxSize / (2 * Math.tan(fovRad / 2));
          const distH = distV / Math.max(0.35, camera.aspect);
          const dist = 1.18 * Math.max(distV, distH);
          controls.target.copy(center);
          camera.position.copy(center).add(new THREE.Vector3(0.35, 0.62, 1).normalize().multiplyScalar(dist));
          camera.near = Math.max(0.1, dist / 100);
          camera.far = dist * 6;
          camera.updateProjectionMatrix();
          controls.minDistance = dist * 0.55;
          controls.maxDistance = dist * 1.7;
          controls.update();
        };
        fitCamera();

        let raf = 0;
        const clock = new THREE.Clock();
        let frames = 0;
        let acc = 0;

        const loop = () => {
          raf = requestAnimationFrame(loop);
          const dt = clock.getDelta();
          mixers.forEach((m) => m.update(dt));
          controls.update();
          // الأسماء ظاهرة دايمًا وبخط صغير — مش بتغطي المكتب
          nameSprites.forEach((s) => {
            s.visible = true;
          });
          renderer.render(scene, camera);
          frames += 1;
          acc += dt;
          if (acc >= 1) {
            setFps(Math.round(frames / acc));
            frames = 0;
            acc = 0;
          }
        };
        loop();

        const onResize = () => {
          if (!host.clientWidth || !host.clientHeight) return;
          camera.aspect = host.clientWidth / host.clientHeight;
          camera.updateProjectionMatrix();
          renderer.setSize(host.clientWidth, host.clientHeight);
          fitCamera();
        };
        window.addEventListener('orientationchange', onResize);
        window.addEventListener('resize', onResize);

        cleanup = () => {
          cancelAnimationFrame(raf);
          window.removeEventListener('resize', onResize);
          renderer.domElement.removeEventListener('pointerup', onClick);
          controls.dispose();
          scene.traverse((o) => {
            const mesh = o as import('three').Mesh;
            if (mesh.isMesh) {
              mesh.geometry?.dispose?.();
              const mat = mesh.material as import('three').Material | import('three').Material[];
              if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
              else mat?.dispose?.();
            }
          });
          renderer.dispose();
          if (renderer.domElement.parentElement === host) host.removeChild(renderer.domElement);
        };
      } catch {
        if (!stop) setErr('العرض 3D مش شغال على المتصفح ده — جرّب تحديث الصفحة.');
      }
    })();

    return () => {
      stop = true;
      cleanup();
    };
  }, [floors, rooms.length]);

  return (
    <div
      style={{
        position: 'relative',
        borderRadius: 16,
        overflow: 'hidden',
        border: '1px solid rgba(220,174,149,0.22)',
        background:
          'radial-gradient(circle at 50% 18%, rgba(122,58,26,0.5) 0%, rgba(38,20,18,0.95) 48%, rgba(12,8,9,1) 100%)',
      }}
    >
      <div ref={hostRef} style={{ height: 420, width: '100%', touchAction: 'none' }} />

      <button
        type="button"
        onClick={() => setShowFps((v) => !v)}
        style={{
          position: 'absolute',
          top: 8,
          insetInlineStart: 8,
          font: 'inherit',
          fontSize: 11,
          padding: '4px 8px',
          borderRadius: 9,
          color: '#fff6ee',
          background: 'rgba(18,10,14,0.7)',
          border: '1px solid rgba(255,236,226,0.22)',
          cursor: 'pointer',
        }}
      >
        {showFps ? `${fps} إطار/ث` : 'FPS'}
      </button>

      {welcome && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(8,5,8,0.72)',
            backdropFilter: 'blur(3px)',
          }}
        >
          <span
            style={{
              fontSize: 20,
              fontWeight: 700,
              color: '#fff6ee',
              padding: '12px 18px',
              borderRadius: 14,
              background: 'rgba(122,58,26,0.55)',
              border: '1px solid rgba(255,226,200,0.28)',
            }}
          >
            أهلاً بيك في {BOARD_NAME}
          </span>
        </div>
      )}

      {active && (
        <div
          role="dialog"
          aria-label="كارت المشروع"
          style={{
            position: 'absolute',
            insetInline: 8,
            bottom: 8,
            padding: '10px 12px',
            borderRadius: 12,
            background: 'rgba(16,10,14,0.92)',
            border: '1px solid rgba(255,236,226,0.18)',
            color: '#fff6ee',
            fontSize: 12,
            lineHeight: 1.7,
          }}
        >
          <button
            type="button"
            onClick={() => setSel('')}
            aria-label="إغلاق"
            style={{ position: 'absolute', top: 4, insetInlineEnd: 8, background: 'transparent', border: 0, color: '#fff6ee', fontSize: 16, cursor: 'pointer' }}
          >
            ×
          </button>
          <b style={{ fontSize: 13 }}>{active.name}</b>
          <div>
            الموظف: {active.staff} · المسؤول الحقيقي: {active.owner || 'مش محدد'}
          </div>
          <div>الحالة: {active.state}</div>
          <div>
            {active.steps} خطوة · {active.open} تاسك مفتوح من {active.total}
          </div>
          {onOpen && (
            <button
              type="button"
              onClick={() => onOpen('projects')}
              style={{
                marginTop: 6,
                font: 'inherit',
                fontSize: 12,
                padding: '5px 10px',
                borderRadius: 9,
                cursor: 'pointer',
                color: '#fff6ee',
                background: 'rgba(122,58,26,0.7)',
                border: '1px solid rgba(255,226,200,0.3)',
              }}
            >
              افتح تاب المشاريع
            </button>
          )}
        </div>
      )}

      <p style={{ margin: 0, padding: '6px 10px 8px', textAlign: 'center', fontSize: 11, color: '#e8d8cf', background: 'rgba(10,6,12,0.55)' }}>
        اسحب للتدوير · قرّب بإصبعين · دوس على دور أو مكتب
      </p>
      {err && <p style={{ margin: 0, padding: '0 10px 8px', fontSize: 11, color: '#e57373' }}>{err}</p>}
    </div>
  );
}
