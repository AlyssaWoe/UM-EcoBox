import { useEffect, useState } from 'react';

/** Current time in epoch seconds, re-rendering every `everyMs`. */
export function useNow(everyMs = 1000): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), everyMs);
    return () => window.clearInterval(id);
  }, [everyMs]);
  return now;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** 23:59:08 style countdown for a number of seconds. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** "5 h 12 min" / "12 min" */
export function duration(seconds: number): string {
  const minutes = Math.max(0, Math.round(seconds / 60));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

const timeFmt = new Intl.DateTimeFormat('en-MY', { hour: 'numeric', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('en-MY', { weekday: 'short', day: 'numeric', month: 'short' });

export function timeOf(epoch: number): string {
  return timeFmt.format(new Date(epoch * 1000));
}

export function dayOf(epoch: number): string {
  return dayFmt.format(new Date(epoch * 1000));
}

/** "today 6:40 pm" / "tomorrow 12:05 pm" / "Thu 3 Dec, 9:00 am" */
export function whenOf(epoch: number): string {
  const date = new Date(epoch * 1000);
  const today = new Date();
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOf(date) - startOf(today)) / 86_400_000);
  const t = timeFmt.format(date);
  if (diffDays === 0) return `today ${t}`;
  if (diffDays === 1) return `tomorrow ${t}`;
  if (diffDays === -1) return `yesterday ${t}`;
  return `${dayFmt.format(date)}, ${t}`;
}

export function grams(g: number): string {
  return g >= 1000 ? `${(g / 1000).toFixed(g >= 10_000 ? 0 : 2)} kg` : `${g} g`;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

export function whatsappUrl(phone: string, text: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}
