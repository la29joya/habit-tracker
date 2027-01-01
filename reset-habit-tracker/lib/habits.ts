export type Freq = "daily" | "weekly" | "monthly";
export type Habit = { id: string; name: string; category: string; freq: Freq; days: number[]; active: boolean; since: string };
export type Status = "done" | "skip" | "moved" | "due";
export type Log = { habit_id: string; date: string; status: Status };
export type Map_ = Record<string, Status>;

// "*" = aktif sejak awal; sisanya bisa diaktifkan bertahap. "@135" = hari (0 Minggu), "~w" = mingguan.
const SEED: Record<string, string> = {
  "🌅 Morning": "*Wake up on schedule|Make the bed|*Drink a glass of water|No social media for first 30 minutes|*Plan 3 priorities|Prepare for work without procrastinating",
  "💼 Career": "Complete assigned work responsibly|*Double-check data, documents and work orders@12345|Practice attention to detail|Communicate clearly at work|Take initiative and ask questions|Record lessons and work mistakes|*Learn Excel, ERP, inventory and PPIC@12345",
  "🧠 Mind": "*Avoid pornography and PMO|Control impulsive behaviors|Avoid unnecessary scrolling|Stay calm under pressure|Let go of what I can't control|*Short daily reflection|Practice gratitude",
  "🗣️ Confidence": "Initiate a conversation|Speak clearly and confidently|Express opinions when appropriate|Maintain eye contact|Avoid nervous laughter and needless apologies|Practice assertiveness and emotional control",
  "💪 Health": "*Gym workout@135|Running session@26|*Protein about 90 g|Eat balanced meals|Drink enough water|*Sleep 7–9 hours|*Track body weight~w",
  "📚 Growth": "*Read 10 pages|Study English 15 min|Study Mandarin 10 min|Learn programming 20 min|Practice critical thinking|Less passive entertainment",
  "💰 Money": "*Record daily expenses|Avoid unnecessary purchases|Follow monthly savings target~m|Review financial progress~w|Improve financial literacy~w",
  "❤️ Relationships": "*Meaningful attention to my partner|Communicate honestly|Listen without getting defensive|Quality time with loved ones~w|Practice empathy and appreciation",
  "🌙 Evening": "Review today's achievements|Note mistakes and lessons|*Prepare tomorrow's priorities|Less phone before bed|Sleep on schedule",
};
export const CATEGORIES = Object.keys(SEED);
export const seed = (since: string) => Object.entries(SEED).flatMap(([category, list]) =>
  list.split("|").map(raw => {
    const active = raw.startsWith("*");
    const [a, f] = raw.replace("*", "").split("~");
    const [name, d] = a.split("@");
    const freq: Freq = f === "w" ? "weekly" : f === "m" ? "monthly" : "daily";
    return { name, category, freq, active, since, days: (d ?? "0123456").split("").map(Number) };
  }));

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parse = (s: string) => new Date(s + "T12:00:00");
export const add = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };

const periodStart = (date: string, f: Freq) =>
  f === "monthly" ? date.slice(0, 8) + "01" : add(date, -((parse(date).getDay() + 6) % 7));
export function periodStatus(h: Habit, date: string, m: Map_): Status | undefined {
  let found: Status | undefined;
  for (let d = periodStart(date, h.freq); periodStart(d, h.freq) === periodStart(date, h.freq); d = add(d, 1)) {
    const s = m[h.id + d];
    if (s === "done") return s;
    if (s) found = s;
  }
  return found;
}
export const isDue = (h: Habit, date: string, m: Map_) =>
  h.active && h.freq === "daily" && (m[h.id + date] === "due" || m[h.id + date] === "done" ||
  (date >= h.since && h.days.includes(parse(date).getDay())));

// Persentase harian: skip/moved tidak dihitung. null = tidak ada jadwal.
export function score(hs: Habit[], date: string, m: Map_): number | null {
  const due = hs.filter(h => isDue(h, date, m) && !["skip", "moved"].includes(m[h.id + date]));
  return due.length ? Math.round(100 * due.filter(h => m[h.id + date] === "done").length / due.length) : null;
}
export const average = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0;
};
// Hari "konsisten" = minimal 80%. Hari tanpa jadwal netral; hari ini belum selesai tidak memutus streak.
export function streaks(hs: Habit[], today: string, m: Map_, days: string[]) {
  let run = 0, best = 0;
  for (const d of days) {
    const s = score(hs, d, m);
    if (s === null) continue;
    if (s >= 80) best = Math.max(best, ++run);
    else if (d !== today) run = 0;
  }
  return { current: run, best };
}
