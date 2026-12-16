'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BOARD_NAME } from '@/lib/board-config';

/**
 * المكتب 3D — المكان اللي المشاريع ساكنة فيه.
 *
 * ٣ أدوار شفافة، وكل مشروع ليه أوضة على دور. اللي واقف في الأوضة هو
 * المسؤول الحقيقي اللي مكتوب على المشروع في اللوحة — مفيش اسم متخترع هنا.
 * الضغط على أوضة بيفتح كارت المشروع، والسحب بيلف المكان، والقرب بإصبعين
 * بيزوّم. الشاشة دي قراءة بس: مفيش أي كتابة ولا تغيير من هنا.
 */

type F = { v: string; src?: string; at?: string };
type Task = { id: string; title: F; status: F; owner: F };
type Step = { id: string; name: F; status: F; tasks: Task[] };
type Project = {
  id: string;
  name: F;
  owner: F;
  status: F;
  kind?: string;
  steps: Step[];
  archived?: boolean;
};

type Room = {
  id: string;
  name: string;
  staff: string;
  owner: string;
  state: string;
  steps: number;
  open: number;
  total: number;
  tone: string;
};

const STATE_TONE: Record<string, string> = {
  شغال: '#63d6a4',
  بيشتغل: '#63d6a4',
  'مستني مراجعة': '#e6b64c',
  'مستني قرارك': '#e6b64c',
  مستني: '#e6b64c',
  متوقف: '#e57373',
  مقفول: '#8b8296',
  خلص: '#8b8296',
  فاضي: '#8b8296',
};

/** أسماء شخصيات الموظفين اللي بتقعد في الأوض — ثابتة بالترتيب عشان متتغيّرش كل تحديث. */
const STAFF_NAMES = [
  'محمد', 'مصطفى', 'هالة', 'نور', 'سارة', 'كريم',
  'منى', 'طارق', 'ياسمين', 'عمرو', 'شيماء', 'حسام',
  'أمينة', 'خالد', 'دينا', 'رامي', 'سلمى', 'ياسر',
];

const FLOOR_CAP = 6;
const ROOM_SPOTS = [
  { x: 6, y: 8 },
  { x: 37, y: 8 },
  { x: 68, y: 8 },
  { x: 6, y: 54 },
  { x: 37, y: 54 },
  { x: 68, y: 54 },
];

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** شخص بشري صغير: راس وشعر وجسم دراعات — مش دايرة ولا أيقونة. */
function Person({ tone, delay }: { tone: string; delay: number }) {
  return (
    <svg className="of3-person" width="22" height="34" viewBox="0 0 22 34" aria-hidden="true" style={{ animationDelay: `${delay}ms` }}>
      <ellipse cx="11" cy="32" rx="7" ry="1.6" fill="rgba(0,0,0,.35)" />
      <path d="M7 15h8l2 9H5z" fill={tone} opacity="0.92" />
      <rect x="5.6" y="23" width="3.2" height="7" rx="1.4" fill="#2b2233" />
      <rect x="13.2" y="23" width="3.2" height="7" rx="1.4" fill="#2b2233" />
      <circle cx="11" cy="9.5" r="5.1" fill="#f0c9a8" />
      <path d="M5.9 9.2a5.1 5.1 0 0 1 10.2 0c0-3.1-2.2-4.9-5.1-4.9S5.9 6.1 5.9 9.2z" fill="#2b2233" />
      <rect x="2.6" y="16.2" width="2.6" height="7.4" rx="1.3" fill="#f0c9a8" />
      <rect x="16.8" y="16.2" width="2.6" height="7.4" rx="1.3" fill="#f0c9a8" />
    </svg>
  );
}

export default function Office3D({
  onOpen,
}: {
  cosmos?: unknown;
  onOpen?: (id: string) => void;
} = {}) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [err, setErr] = useState('');
  const [rot, setRot] = useState(-18);
  const [tilt, setTilt] = useState(58);
  const [zoom, setZoom] = useState(1);
  const [sel, setSel] = useState<string>('');
  const [welcome, setWelcome] = useState(true);
  const [narrow, setNarrow] = useState(false);
  const drag = useRef<{ x: number; y: number; rot: number; tilt: number } | null>(null);
  const pinch = useRef<{ d: number; zoom: number } | null>(null);

  useEffect(() => {
    const on = () => setNarrow(window.innerWidth <= 760);
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setWelcome(false), 4200);
    return () => clearTimeout(t);
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/state', { cache: 'no-store' });
      if (!r.ok) {
        setErr('مش عارفة أوصل للوحة.');
        return;
      }
      const j = await r.json();
      const list: Project[] = Array.isArray(j?.state?.projects) ? j.state.projects : [];
      const next: Room[] = list
        .filter((p) => !p.archived)
        .slice(0, 18)
        .map((p, idx) => {
          const tasks = (p.steps || []).flatMap((s) => s.tasks || []);
          const open = tasks.filter((t) => {
            const st = String(t?.status?.v || '');
            return st !== 'خلص' && st !== 'done' && st !== 'مقفول';
          }).length;
          const state = String(p?.status?.v || 'فاضي');
          return {
            id: p.id,
            name: String(p?.name?.v || 'مشروع'),
            staff: STAFF_NAMES[idx % STAFF_NAMES.length],
            owner: String(p?.owner?.v || ''),
            state,
            steps: (p.steps || []).length,
            open,
            total: tasks.length,
            tone: STATE_TONE[state] || '#c9a227',
          };
        });
      setRooms(next);
      setErr('');
    } catch {
      setErr('مش عارفة أوصل للوحة.');
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  const floors = useMemo(() => {
    const out: Room[][] = [];
    for (let i = 0; i < rooms.length; i += FLOOR_CAP) out.push(rooms.slice(i, i + FLOOR_CAP));
    return out.length ? out : [[], [], []];
  }, [rooms]);

  const active = rooms.find((r) => r.id === sel) || null;

  const reset = () => {
    setRot(-18);
    setTilt(58);
    setZoom(1);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, rot, tilt };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
    setRot(clamp(d.rot + dx * 0.22, -70, 70));
    setTilt(clamp(d.tilt - dy * 0.2, 28, 76));
  };
  const onPointerUp = () => {
    drag.current = null;
  };
  const onWheel = (e: React.WheelEvent) => {
    setZoom((z) => clamp(z - e.deltaY * 0.0012, 0.65, 1.8));
  };
  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinch.current = { d: Math.hypot(dx, dy), zoom };
    }
  };
  const onTouchMove = (e: React.TouchEvent) => {
    const p = pinch.current;
    if (!p || e.touches.length !== 2) return;
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    const d = Math.hypot(dx, dy);
    if (p.d > 0) setZoom(clamp((p.zoom * d) / p.d, 0.65, 1.8));
  };
  const onTouchEnd = () => {
    pinch.current = null;
  };

  const plateW = narrow ? 300 : 620;
  const plateH = narrow ? 190 : 300;

  return (
    <div className="of3-wrap">
      <style>{`
        @keyframes of3bob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-1.4px) } }
        @keyframes of3in { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
        @keyframes of3walk { 0% { transform: translateX(0) } 45% { transform: translateX(46px) } 55% { transform: translateX(46px) } 100% { transform: translateX(0) } }
        @keyframes of3type { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-0.8px) } }
        @media (prefers-reduced-motion: reduce) {
          .of3-person, .of3-walker { animation: none !important; }
        }
        .of3-person { animation: of3bob 2.6s ease-in-out infinite; }
        .of3-wrap { position: relative; border-radius: 16px; overflow: hidden;
          background: radial-gradient(circle at 50% 22%, rgba(122, 58, 26, 0.55) 0%, rgba(42, 22, 20, 0.94) 46%, rgba(14, 9, 10, 1) 100%);
          border: 1px solid rgba(220, 174, 149, 0.22); }
        .of3-scene { height: ${narrow ? 380 : 460}px; display: flex; align-items: center; justify-content: center;
          perspective: 1100px; touch-action: none; cursor: grab; }
        .of3-world { transform-style: preserve-3d; transition: transform .12s linear; }
        .of3-floor { position: absolute; transform-style: preserve-3d; }
        .of3-slab { position: absolute; inset: 0; border-radius: 10px;
          background: linear-gradient(180deg, rgba(38, 96, 92, 0.5), rgba(18, 62, 60, 0.62));
          border: 1px solid rgba(126, 226, 208, 0.35);
          box-shadow: 0 0 26px rgba(64, 200, 178, 0.14), inset 0 0 40px rgba(80, 220, 196, 0.08); }
        .of3-room { position: absolute; width: 28%; height: 40%; border: 0; padding: 0; background: transparent;
          cursor: pointer; transform-style: preserve-3d; }
        .of3-tile { position: absolute; inset: 0; border-radius: 6px;
          background: linear-gradient(180deg, rgba(236, 236, 240, 0.16), rgba(120, 120, 140, 0.12));
          border: 1px solid rgba(226, 226, 240, 0.22); }
        .of3-rug { position: absolute; left: 12%; bottom: 8%; width: 52%; height: 42%; border-radius: 3px;
          background: linear-gradient(180deg, rgba(214, 122, 62, 0.85), rgba(160, 78, 40, 0.8)); }
        .of3-desk { position: absolute; right: 14%; bottom: 18%; width: 30%; height: 26%; border-radius: 2px;
          background: #e8e2ea; box-shadow: 0 1px 0 rgba(0,0,0,.4); }
        .of3-mon { position: absolute; right: 20%; bottom: 34%; width: 12%; height: 14%; border-radius: 1px;
          background: #9fd8ff; box-shadow: 0 0 6px rgba(140, 210, 255, .6); }
        .of3-man { position: absolute; right: 16%; bottom: 24%; transform-style: preserve-3d; animation: of3type 3.4s ease-in-out infinite; }
        .of3-walker { position: absolute; left: 14%; bottom: 52%; animation: of3walk 7s ease-in-out infinite; opacity: .95; }
        .of3-plate { position: absolute; left: 50%; bottom: 2px; transform: translateX(-50%) rotateX(-58deg);
          font-size: ${narrow ? 10 : 11.5}px; font-weight: 600; line-height: 1.35; padding: 1px 6px; border-radius: 6px; white-space: nowrap;
          color: #fff6ee; background: rgba(18, 10, 14, 0.82); border: 1px solid rgba(255, 236, 226, 0.16); }
        .of3-hint { margin: 0; padding: 6px 10px 8px; text-align: center; font-size: ${narrow ? 10 : 11.5}px;
          color: #e8d8cf; background: rgba(10, 6, 12, 0.55); }
        .of3-reset { position: absolute; top: 8px; inset-inline-start: 8px; z-index: 3;
          font: inherit; font-size: 11px; padding: 5px 9px; border-radius: 9px; cursor: pointer;
          color: #fff6ee; background: rgba(18, 10, 14, 0.78); border: 1px solid rgba(255, 236, 226, 0.22); }
        .of3-welcome { position: absolute; inset: 0; z-index: 4; display: flex; align-items: center; justify-content: center;
          background: rgba(8, 5, 8, 0.72); backdrop-filter: blur(3px); animation: of3in .5s ease-out; }
        .of3-welcome span { font-size: ${narrow ? 17 : 22}px; font-weight: 700; color: #fff6ee;
          padding: 12px 18px; border-radius: 14px; background: rgba(122, 58, 26, 0.55);
          border: 1px solid rgba(255, 226, 200, 0.28); }
        .of3-card { position: absolute; inset-inline: 8px; bottom: 8px; z-index: 3; padding: 10px 12px;
          border-radius: 12px; background: rgba(16, 10, 14, 0.92); border: 1px solid rgba(255, 236, 226, 0.18);
          color: #fff6ee; font-size: 12px; line-height: 1.7; }
        .of3-card b { font-size: 13px; }
        .of3-close { position: absolute; top: 6px; inset-inline-end: 8px; background: transparent; border: 0;
          color: #fff6ee; font-size: 16px; cursor: pointer; }
      `}</style>

      <button type="button" className="of3-reset" onClick={reset}>رجّع الزاوية</button>

      <div
        className="of3-scene"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <div
          className="of3-world"
          style={{
            width: plateW,
            height: plateH,
            position: 'relative',
            transform: `rotateX(${tilt}deg) rotateZ(${rot}deg) scale(${zoom})`,
          }}
        >
          {floors.map((floorRooms, fi) => (
            <div
              key={fi}
              className="of3-floor"
              style={{
                width: plateW,
                height: plateH,
                left: 0,
                top: 0,
                transform: `translateY(${(fi - (floors.length - 1) / 2) * (narrow ? 128 : 168)}px) translateZ(0)`,
              }}
            >
              <div className="of3-slab" />
              {floorRooms.map((room, ri) => {
                const spot = ROOM_SPOTS[ri] || { x: 6, y: 8 };
                return (
                  <button
                    key={room.id}
                    type="button"
                    className="of3-room"
                    style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                    onClick={() => setSel((cur) => (cur === room.id ? '' : room.id))}
                    title={`${room.name} — ${room.state}`}
                    aria-label={`${room.name} — ${room.state}`}
                  >
                    <span className="of3-tile" />
                    <span className="of3-rug" />
                    <span className="of3-desk" />
                    <span className="of3-mon" />
                    <span className="of3-man">
                      <Person tone={room.tone} delay={ri * 180} />
                    </span>
                    {ri % 3 === 0 && (
                      <span className="of3-walker">
                        <Person tone="#c9a227" delay={600 + ri * 90} />
                      </span>
                    )}
                    <span className="of3-plate">{room.staff}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {welcome && (
          <div className="of3-welcome" role="status">
            <span>أهلاً بيك في {BOARD_NAME}</span>
          </div>
        )}

        {active && (
          <div className="of3-card" role="dialog" aria-label="كارت المشروع">
            <button type="button" className="of3-close" onClick={() => setSel('')} aria-label="إغلاق">×</button>
            <b>{active.name}</b>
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
                  background: 'rgba(122, 58, 26, 0.7)',
                  border: '1px solid rgba(255, 226, 200, 0.3)',
                }}
              >
                افتح تاب المشاريع
              </button>
            )}
          </div>
        )}
      </div>

      <p className="of3-hint">اسحب للتدوير · قرّب بإصبعين · دوس على دور أو مكتب</p>
      {err && <p className="of3-hint" style={{ color: '#e57373' }}>{err}</p>}
      {!err && rooms.length === 0 && <p className="of3-hint">مفيش مشاريع لسه — أول مشروع هيفتح أوضة هنا.</p>}
    </div>
  );
}
