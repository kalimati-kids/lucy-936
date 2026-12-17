'use client';

/**
 * أعلى اللوحة: عدادات بتتحسب من الشغل اللي على اللوحة نفسها، وقسم «مستني منك
 * النهاردة» بأهم تلات حاجات محتاجة قرار صاحب اللوحة، وزرار «اسألني».
 *
 * مفيش رقم مكتوب بالإيد هنا: كل عدّاد بيتحسب من المشاريع والخطوات والتاسكات
 * اللي في اللوحة، وبيتغير أول ما الشغل يتغير.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Board, Note } from '@/lib/types';
import { val } from '@/lib/types';
import { BOARD_NAME, BOARD_TZ } from '@/lib/board-config';

type Row = {
  projectId: string;
  projectName: string;
  stepName: string;
  taskId: string;
  title: string;
  owner: string;
  status: string;
  why: string;
};

const open = (s: string) => s !== 'done';

function dayKey(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: BOARD_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export type Counts = {
  projects: number;
  onHim: number;
  outside: number;
  doneToday: number;
};

/** كل الأرقام دي بتتحسب من اللوحة، مفيش ولا رقم ثابت. */
export function boardCounts(board: Board, owner: string): Counts {
  let projects = 0;
  let onHim = 0;
  let outside = 0;
  let doneToday = 0;
  const today = dayKey(new Date().toISOString());
  for (const p of board.projects || []) {
    if (p.kind !== 'parked' && val(p.status) !== 'done') projects += 1;
    for (const s of p.steps || []) {
      for (const t of s.tasks || []) {
        const status = val(t.status);
        const own = val(t.owner);
        if (!open(status)) {
          if (dayKey((t.status as any)?.at) === today) doneToday += 1;
          continue;
        }
        if (own === owner) onHim += 1;
        else if (own && own !== 'لوسي') outside += 1;
      }
    }
  }
  return { projects, onHim, outside, doneToday };
}

/** أهم تلات حاجات محتاجة قراره: اللي مستنياه الأول، وبعده الواقف، وبعده الشغال. */
export function needsHim(board: Board, owner: string, n = 3): Row[] {
  const rows: Row[] = [];
  for (const p of board.projects || []) {
    if (p.kind === 'parked') continue;
    for (const s of p.steps || []) {
      for (const t of s.tasks || []) {
        const status = val(t.status);
        if (!open(status)) continue;
        const own = val(t.owner);
        let why = '';
        let rank = 9;
        if (own === owner) {
          why = 'قرارك';
          rank = 0;
        } else if (status === 'blocked') {
          why = 'واقف';
          rank = 1;
        } else if (status === 'waiting') {
          why = 'مستني حد';
          rank = 2;
        } else {
          why = 'شغال';
          rank = 3;
        }
        rows.push({
          projectId: p.id,
          projectName: val(p.name),
          stepName: val(s.name),
          taskId: t.id,
          title: val(t.title),
          owner: own,
          status,
          why,
        });
        (rows[rows.length - 1] as any).rank = rank;
      }
    }
  }
  const sorted = rows.sort((a: any, b: any) => a.rank - b.rank);
  const seen = new Set<string>();
  const picks: Row[] = [];
  for (const r of sorted) {
    if (seen.has(r.projectId)) continue;
    seen.add(r.projectId);
    picks.push(r);
    if (picks.length === n) break;
  }
  for (const r of sorted) {
    if (picks.length === n) break;
    if (picks.some((x) => x.taskId === r.taskId)) continue;
    picks.push(r);
  }
  return picks;
}

export default function TopNow({
  board,
  owner,
  onOpen,
}: {
  board: Board;
  owner: string;
  onOpen: (projectId: string) => void;
}) {
  const bandRef = useRef<HTMLDivElement | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState('');

  const counts = useMemo(() => boardCounts(board, owner), [board, owner]);
  const rows = useMemo(() => needsHim(board, owner, 3), [board, owner]);

  // ارتفاع الشريط بيتقاس ويتحط في متغير CSS، فاللوحة تحته تاخد الباقي بالظبط
  useLayoutEffect(() => {
    const set = () => {
      const h = bandRef.current?.offsetHeight || 0;
      document.documentElement.style.setProperty('--band-h', `${h}px`);
    };
    set();
    window.addEventListener('resize', set);
    return () => window.removeEventListener('resize', set);
  }, [counts, rows.length]);

  const loadNotes = () => {
    fetch('/api/notes', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const list: Note[] = Array.isArray(j?.notes) ? j.notes : [];
        setNotes(list.slice(-8).reverse());
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (askOpen) loadNotes();
  }, [askOpen]);

  const send = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setSent('');
    try {
      const r = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text, target: { kind: 'board', label: BOARD_NAME } }),
      });
      if (r.ok) {
        setDraft('');
        setSent('وصلت للوسي.');
        loadNotes();
      } else {
        setSent('مش اتبعتت — جرّب تاني.');
      }
    } catch {
      setSent('مش اتبعتت — جرّب تاني.');
    } finally {
      setSending(false);
    }
  };

  const updated = board.updatedAt
    ? new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
        timeZone: BOARD_TZ,
        day: 'numeric',
        month: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date(board.updatedAt))
    : '';

  return (
    <div className="topnow" ref={bandRef}>
      <div className="topnow-head">
        <div className="topnow-id">
          <span className="topnow-name">{BOARD_NAME}</span>
          <span className="topnow-sub">
            بتاعت {owner}
            {updated ? ` · آخر تحديث ${updated}` : ''}
          </span>
        </div>
        <button type="button" className="topnow-ask" onClick={() => setAskOpen(true)}>
          <span className="topnow-ask-glyph">✦</span>
          اسألني
        </button>
      </div>

      <div className="topnow-stats">
        <div className="topnow-stat">
          <b className="mono">{counts.projects}</b>
          <span>مشروع شغال</span>
        </div>
        <div className="topnow-stat me">
          <b className="mono">{counts.onHim}</b>
          <span>حاجة مستنياك</span>
        </div>
        <div className="topnow-stat">
          <b className="mono">{counts.outside}</b>
          <span>مستنية حد براك</span>
        </div>
        <div className="topnow-stat done">
          <b className="mono">{counts.doneToday}</b>
          <span>خلصوا النهاردة</span>
        </div>
      </div>

      <div className="topnow-today">
        <div className="topnow-today-head">
          <span className="topnow-kicker">مستني منك النهاردة</span>
          <span className="topnow-count mono">{rows.length} حاجات</span>
        </div>
        {rows.length === 0 ? (
          <p className="topnow-empty">مفيش حاجة مستنياك دلوقتي — كل الشغل ماشي.</p>
        ) : (
          <div className="topnow-rows">
            {rows.map((r) => (
              <div className="topnow-row" key={r.taskId}>
                <div className="topnow-row-body">
                  <span className="topnow-task">{r.title}</span>
                  <span className="topnow-meta">
                    {r.projectName}
                    {r.stepName ? ' / ' + r.stepName : ''}
                  </span>
                </div>
                <span className={'topnow-why' + (r.why === 'قرارك' ? ' me' : '')}>{r.why}</span>
                <button type="button" className="topnow-open" onClick={() => onOpen(r.projectId)}>
                  افتح
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {askOpen && (
        <div className="ask-backdrop" onClick={() => setAskOpen(false)}>
          <div
            className="ask-sheet glass"
            role="dialog"
            aria-modal="true"
            aria-label="اسألني"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ask-head">
              <span className="ask-title">اسألني</span>
              <button type="button" className="ask-close" onClick={() => setAskOpen(false)} aria-label="اقفل">
                ×
              </button>
            </div>
            <p className="ask-hint">اكتب سؤالك أو اللي عايز يتعمل. الرسالة بتوصل للوسي وهي بترد هنا في أول مزامنة.</p>
            <textarea
              className="ask-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="اكتب هنا…"
              rows={3}
            />
            <div className="ask-actions">
              <button type="button" className="ask-send" onClick={send} disabled={sending || !draft.trim()}>
                {sending ? 'بيبعت…' : 'ابعت'}
              </button>
              {sent && <span className="ask-sent">{sent}</span>}
            </div>
            {notes.length > 0 && (
              <div className="ask-list">
                <span className="topnow-kicker">آخر اللي بعتّه</span>
                {notes.map((n) => (
                  <div className="ask-note" key={n.id}>
                    <span className="ask-note-text">{n.text}</span>
                    <span className="ask-note-state">
                      {n.status === 'answered' && n.reply ? 'الرد: ' + n.reply : 'مستنية رد لوسي'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
