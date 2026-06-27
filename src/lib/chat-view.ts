// Pure chat layout: turns a flat message list into rows with day dividers and
// WhatsApp-style grouping flags. No React, no I/O — unit-tested.
import type { ChatMessage } from '@/lib/message-types';

export type ChatRow =
  | { type: 'divider'; id: string; label: string }
  | {
      type: 'message';
      msg: ChatMessage;
      showName: boolean;
      showAvatar: boolean;
      showTail: boolean;
    };

function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function formatDayDivider(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const yest = new Date(now);
  yest.setDate(yest.getDate() - 1);
  if (dayKey(iso) === dayKey(now.toISOString())) return 'Today';
  if (dayKey(iso) === dayKey(yest.toISOString())) return 'Yesterday';
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

export function decorateMessages(msgs: ChatMessage[], now: Date = new Date()): ChatRow[] {
  const rows: ChatRow[] = [];
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    const prev = msgs[i - 1];
    const next = msgs[i + 1];
    const newDay = !prev || dayKey(prev.createdAt) !== dayKey(m.createdAt);
    if (newDay) {
      rows.push({ type: 'divider', id: `d-${m.id}`, label: formatDayDivider(m.createdAt, now) });
    }
    const isSystem = m.kind === 'system';
    const firstOfRun = newDay || !prev || prev.senderId !== m.senderId;
    const nextNewDay = !next || dayKey(next.createdAt) !== dayKey(m.createdAt);
    const lastOfRun = nextNewDay || next.senderId !== m.senderId;
    const incoming = !m.mine && !isSystem;
    rows.push({
      type: 'message',
      msg: m,
      showName: incoming && firstOfRun,
      showAvatar: incoming && lastOfRun, // avatar sits at the bottom of a run (WhatsApp)
      showTail: !isSystem && lastOfRun,
    });
  }
  return rows;
}
