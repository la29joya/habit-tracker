"use client";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { db } from "@/lib/db";
import { Habit, Log, Map_, Status, Freq, CATEGORIES, seed, iso, add, parse, score, average, streaks, isDue, periodStatus } from "@/lib/habits";

type Note = { date: string; text: string; weight: number | null };
const TABS = [["today", "✓", "Today"], ["stats", "◔", "Progress"], ["journal", "✎", "Journal"], ["habits", "☰", "Habits"]] as const;

export default function Page() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    document.documentElement.dataset.theme = localStorage.getItem("theme") ?? "light";
    navigator.serviceWorker?.register("/sw.js");
    db.auth.getSession().then(r => setSession(r.data.session));
    const { data } = db.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  if (session === undefined) return <p className="p-8">Loading…</p>;
  return session ? <App key={session.user.id} /> : <Auth />;
}

function Auth() {
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [msg, setMsg] = useState("");
  async function go(signup: boolean) {
    const c = { email, password };
    const { error } = signup ? await db.auth.signUp(c) : await db.auth.signInWithPassword(c);
    setMsg(error?.message ?? (signup ? "Account created. If asked, confirm via email, then sign in." : ""));
  }
  return <main className="max-w-sm mx-auto p-6 pt-24 grid gap-3">
    <h1 className="text-5xl font-extrabold">RESET</h1><p>Small steps, every day.</p>
    <input className="field" type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
    <input className="field" type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} />
    <button className="btn" onClick={() => go(false)}>Sign in</button>
    <button onClick={() => go(true)}>Create account</button>
    <p role="status">{msg}</p>
  </main>;
}

async function fetchLogs(): Promise<Log[]> {
  const all: Log[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("logs").select("habit_id,date,status").order("date").order("habit_id").range(from, from + 999);
    if (error) throw error;
    all.push(...(data as Log[]));
    if (data.length < 1000) return all;
  }
}

function App() {
  const today = iso(new Date());
  const [tab, setTab] = useState<string>("today"), [date, setDate] = useState(today);
  const [habits, setHabits] = useState<Habit[]>([]), [m, setM] = useState<Map_>({}), [notes, setNotes] = useState<Record<string, Note>>({});
  const [ready, setReady] = useState(false), [err, setErr] = useState("");
  const check = (e: { message: string } | null) => { if (e) setErr("Not saved: " + e.message + ". Reload and try again."); };

  async function load() {
    let { data, error } = await db.from("habits").select("*").order("name");
    if (error) throw error;
    if (!data?.length) {
      const u = await db.from("habits").upsert(seed(today), { onConflict: "user_id,name", ignoreDuplicates: true });
      if (u.error) throw u.error;
      const r = await db.from("habits").select("*").order("name");
      if (r.error) throw r.error;
      data = r.data;
    }
    const j = await db.from("journal").select("date,text,weight");
    if (j.error) throw j.error;
    setHabits(data as Habit[]);
    setM(Object.fromEntries((await fetchLogs()).map(l => [l.habit_id + l.date, l.status])));
    setNotes(Object.fromEntries((j.data as Note[]).map(n => [n.date, n])));
    setReady(true);
  }
  useEffect(() => { load().catch(e => setErr(e.message)); }, []);

  async function mark(h: Habit, d: string, s: Status | null) {
    setM(old => { const n = { ...old }; if (s) n[h.id + d] = s; else delete n[h.id + d]; return n; });
    const r = s ? await db.from("logs").upsert({ habit_id: h.id, date: d, status: s })
      : await db.from("logs").delete().match({ habit_id: h.id, date: d });
    check(r.error);
  }
  function toggle(h: Habit) {
    if (h.freq === "daily") return mark(h, date, m[h.id + date] === "done" ? null : "done");
    // mingguan/bulanan: batalkan di tanggal asli penyelesaiannya
    if (periodStatus(h, date, m) !== "done") return mark(h, date, "done");
    const key = (d: string) => h.freq === "monthly" ? d.slice(0, 7) : weekOf(d);
    for (let i = -31; i <= 31; i++) { const d = add(date, i); if (key(d) === key(date) && m[h.id + d] === "done") mark(h, d, null); }
  }
  const weekOf = (d: string) => add(d, -((parse(d).getDay() + 6) % 7));
  async function reschedule(h: Habit) {
    let next = add(date, 1);
    while (isDue(h, next, m)) next = add(next, 1);
    await mark(h, date, "moved");
    await mark(h, next, "due");
  }

  if (!ready) return <p className="p-8">{err || "Loading your habits…"}</p>;

  const days = Array.from({ length: 365 }, (_, i) => add(today, i - 364));
  const st = streaks(habits, today, m, days);
  const total = Object.values(m).filter(s => s === "done").length;
  const pct = score(habits, date, m);
  const month = days.slice(-30);
  const cats = CATEGORIES.map(c => {
    const hs = habits.filter(h => h.category === c);
    return { c, n: hs.filter(h => h.active && h.freq === "daily").length, v: average(month.map(d => score(hs, d, m))), any: month.some(d => score(hs, d, m) !== null) };
  }).filter(x => x.any);

  const row = (h: Habit) => {
    const s = h.freq === "daily" ? m[h.id + date] : periodStatus(h, date, m);
    return <li key={h.id} className="flex items-center gap-3 py-2">
      <button aria-pressed={s === "done"} aria-label={"Done: " + h.name} onClick={() => toggle(h)}
        className={"size-8 shrink-0 rounded-full border-2 border-(--accent) " + (s === "done" ? "bg-(--accent) text-(--card)" : "")}>{s === "done" ? "✓" : ""}</button>
      <span className={"flex-1 " + (s && s !== "due" ? "text-(--mute)" : "")}>{h.name}{s === "skip" && " (skipped)"}{s === "moved" && " (moved)"}</span>
      {s !== "done" && h.freq === "daily" && h.days.length < 7 && s !== "moved" && <button className="text-sm text-(--mute)" onClick={() => reschedule(h)}>Move</button>}
      {s !== "done" && s !== "moved" && <button className="text-sm text-(--mute)" onClick={() => mark(h, date, s === "skip" ? null : "skip")}>{s === "skip" ? "Undo" : "Skip"}</button>}
    </li>;
  };
  const stat = (label: string, v: string | number) => <div className="card"><b className="text-3xl">{v}</b><p className="text-sm text-(--mute)">{label}</p></div>;
  const note = notes[date] ?? { date, text: "", weight: null };
  const editNote = (p: Partial<Note>) => setNotes({ ...notes, [date]: { ...note, ...p } });

  const heat = <div className="card overflow-x-auto"><h2 className="font-bold mb-2">Consistency, last 20 weeks</h2>
    <div className="grid grid-rows-7 grid-flow-col gap-1 w-max">
      {days.slice(-(133 + ((parse(today).getDay() + 6) % 7) + 1)).map(d => { const v = score(habits, d, m);
        return <button key={d} title={`${d}: ${v ?? "–"}%`} aria-label={`${d}: ${v ?? 0}%`} onClick={() => { setDate(d); setTab("today"); }}
          className="size-3.5 rounded-sm" style={{ background: v ? `color-mix(in srgb, var(--accent) ${25 + v * .75}%, var(--line))` : "var(--line)" }} />; })}
    </div><p className="text-sm text-(--mute) mt-2">Tap a day to see or edit its history.</p></div>;

  return <div className="md:pl-52">
    <nav className="fixed z-10 bottom-0 inset-x-0 flex justify-around bg-(--card) border-t md:border-r border-(--line) p-2 pb-[max(8px,env(safe-area-inset-bottom))] md:top-0 md:right-auto md:w-52 md:flex-col md:justify-start md:gap-2 md:p-4">
      <strong className="hidden md:block text-2xl mb-4">RESET</strong>
      {TABS.map(([id, icon, label]) => <button key={id} onClick={() => setTab(id)} className={"px-3 py-2 rounded-xl flex flex-col md:flex-row md:gap-3 items-center " + (tab === id ? "text-(--accent) font-bold bg-(--bg)" : "")}><span>{icon}</span><span className="text-xs md:text-base">{label}</span></button>)}
    </nav>
    <main className="max-w-2xl mx-auto p-4 pb-28 grid gap-4">
      <header className="flex justify-between items-center">
        <input aria-label="Date" type="date" className="field !w-auto" max={today} value={date} onChange={e => setDate(e.target.value || today)} />
        <div className="flex gap-4">
          <button onClick={() => { const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = t; localStorage.setItem("theme", t); }}>◐ Theme</button>
          <button onClick={() => db.auth.signOut()}>Sign out</button>
        </div>
      </header>
      {err && <p role="alert" className="card">{err}</p>}

      {tab === "today" && <>
        <section className="card">
          <h1 className="text-6xl font-extrabold">{pct ?? 0}%</h1>
          <div className="h-2 rounded bg-(--line) my-2"><div className="h-2 rounded bg-(--accent) transition-all duration-500" style={{ width: `${pct ?? 0}%` }} /></div>
          <p>{(pct ?? 0) >= 80 ? "Consistent day. That's enough." : "One small habit is a good next step."} Streak: {st.current}</p>
        </section>
        {(["daily", "weekly", "monthly"] as Freq[]).map(f => {
          const list = habits.filter(h => f === "daily" ? isDue(h, date, m) : h.active && h.freq === f);
          return list.length > 0 && <section key={f} className="card"><h2 className="font-bold capitalize">{f} habits</h2>
            {CATEGORIES.filter(c => list.some(h => h.category === c)).map(c => <div key={c}><h3 className="mt-3 text-sm text-(--mute)">{c}</h3><ul>{list.filter(h => h.category === c).map(row)}</ul></div>)}
          </section>;
        })}
      </>}

      {tab === "stats" && <>
        <div className="grid grid-cols-2 gap-3">
          {stat("Current streak (days)", st.current)}{stat("Longest streak, past year", st.best)}
          {stat("Last 7 days", average(days.slice(-7).map(d => score(habits, d, m))) + "%")}{stat("Habits completed", total)}
        </div>
        <section className="card"><h2 className="font-bold">Last 30 days</h2>
          <div className="flex items-end gap-1 h-28 mt-2">{month.map(d => <div key={d} title={d} className="flex-1 rounded-t bg-(--accent)" style={{ height: `${Math.max(score(habits, d, m) ?? 0, 2)}%` }} />)}</div></section>
        {heat}
        <section className="card"><h2 className="font-bold">By category, 30 days</h2>
          {cats.map(x => <div key={x.c} className="mt-2"><div className="flex justify-between text-sm"><span>{x.c}</span><span>{x.v}%</span></div><div className="h-1.5 bg-(--line) rounded"><div className="h-1.5 bg-(--accent) rounded" style={{ width: x.v + "%" }} /></div></div>)}</section>
        <section className="card"><h2 className="font-bold">Where to focus</h2>
          {cats.filter(x => x.v < 70).sort((a, b) => a.v - b.v).slice(0, 2).map(x => <p key={x.c} className="mt-2">{x.c} is at {x.v}%. {x.n > 3 ? "Try pausing one habit so the rest stick." : "Pick one habit and tie it to a fixed time."}</p>)}
          {cats.every(x => x.v >= 70) && <p>No weak area right now. Keep the same load.</p>}</section>
        <section className="card"><h2 className="font-bold">Badges</h2>
          {([["First step", total >= 1], ["7-day streak", st.best >= 7], ["30-day streak", st.best >= 30], ["100 completions", total >= 100], ["500 completions", total >= 500]] as const).map(([n, ok]) => <p key={n} className={ok ? "" : "text-(--mute)"}>{ok ? "🏅" : "🔒"} {n}</p>)}</section>
      </>}

      {tab === "journal" && <>
        <section className="card grid gap-3"><h2 className="font-bold">Reflection for {date}</h2>
          <textarea className="field" rows={7} placeholder="What went well? What did I learn? What are tomorrow's 3 priorities?" value={note.text} onChange={e => editNote({ text: e.target.value })} />
          <input className="field" type="number" step="0.1" placeholder="Body weight (kg), optional" value={note.weight ?? ""} onChange={e => editNote({ weight: e.target.value ? Number(e.target.value) : null })} />
          <button className="btn" onClick={async () => { setErr(""); const r = await db.from("journal").upsert(note); check(r.error); if (!r.error) alert("Saved"); }}>Save reflection</button>
        </section>
        {Object.values(notes).sort((a, b) => b.date.localeCompare(a.date)).map(n => <button key={n.date} className="card text-left" onClick={() => setDate(n.date)}><b>{n.date}</b>{n.weight && ` · ${n.weight} kg`}<p className="line-clamp-2">{n.text}</p></button>)}
      </>}

      {tab === "habits" && <Manage habits={habits} today={today} reload={() => load().catch(e => setErr(e.message))} check={check} />}
    </main>
  </div>;
}

function Manage({ habits, today, reload, check }: { habits: Habit[]; today: string; reload: () => void; check: (e: { message: string } | null) => void }) {
  const blank: Habit = { id: "", name: "", category: CATEGORIES[0], freq: "daily", days: [0, 1, 2, 3, 4, 5, 6], active: true, since: today };
  const [f, setF] = useState<Habit>(blank);
  async function save(h: Habit) {
    if (!h.name.trim()) return;
    const { id, ...body } = h;
    const r = id ? await db.from("habits").update(body).eq("id", id) : await db.from("habits").insert(body);
    check(r.error); setF(blank); reload();
  }
  return <>
    <section className="card grid gap-2"><h2 className="font-bold">{f.id ? "Edit habit" : "Add habit"}</h2>
      <input className="field" placeholder="Habit name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
      <select className="field" value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select>
      <select className="field" value={f.freq} onChange={e => setF({ ...f, freq: e.target.value as Freq })}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select>
      {f.freq === "daily" && <div className="flex gap-1">{["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d, i) => <button key={d} aria-pressed={f.days.includes(i)} onClick={() => setF({ ...f, days: f.days.includes(i) ? f.days.filter(x => x !== i) : [...f.days, i] })} className={"flex-1 py-1 rounded-lg border border-(--line) " + (f.days.includes(i) ? "bg-(--accent) text-(--card)" : "")}>{d}</button>)}</div>}
      <button className="btn" onClick={() => save(f)}>{f.id ? "Save changes" : "Add habit"}</button>
      {f.id && <button onClick={() => setF(blank)}>Cancel</button>}
    </section>
    <p>{habits.filter(h => h.active).length} active. Add more only when these feel easy.</p>
    {CATEGORIES.map(c => <section key={c} className="card"><h2 className="font-bold">{c}</h2>
      {habits.filter(h => h.category === c).map(h => <div key={h.id} className="flex gap-3 items-center py-2">
        <input type="checkbox" aria-label={"Active: " + h.name} checked={h.active} onChange={() => save({ ...h, active: !h.active, since: h.active ? h.since : today })} />
        <span className="flex-1">{h.name} <small className="text-(--mute)">{h.freq}</small></span>
        <button onClick={() => { setF(h); window.scrollTo(0, 0); }}>Edit</button>
        <button onClick={async () => { if (!confirm(`Delete "${h.name}" and its history?`)) return; const r = await db.from("habits").delete().eq("id", h.id); check(r.error); reload(); }}>Delete</button>
      </div>)}
    </section>)}
  </>;
}
