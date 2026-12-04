import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, FileUp, Loader2, Plus, Send, Sparkles, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { draftJobDescription, extractTasks, jobProfile, matchOnet, reconcileTasks, type JobProfile, type OnetCandidate } from "@/lib/quick-plan.functions";
import { searchOccupations } from "@/lib/onet.functions";
import { INTERVIEW_QUESTIONS, interviewsDone, MIN_INTERVIEWS, ratingSummary, type Interview, type Job, type LocalTask, type TeamRole } from "@/lib/workflow";
import type { OnetElement } from "@/lib/onet-api";
import type { Rating } from "@/lib/assessment-rules";
import { GuidedRatings } from "./GuidedRatings";
import { useWorkspace } from "./WorkspaceStore";

export type StepProps = { job: Job; roles: TeamRole[]; meName: string; update: (fn: (j: Job) => Job) => void; locked: boolean };

const now = () => new Date().toISOString();
export const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

export function Done({ children }: { children: React.ReactNode }) {
  return (
    <p className="flow-done">
      <CheckCircle2 className="size-4" /> {children}
    </p>
  );
}

/** Reopening an earlier step sends everything after it back for review. */
const reopenFrom = (j: Job, from: "description" | "interviews" | "match"): Job => {
  const out = { ...j, plan: { ...j.plan, approvedBy: null }, test: { expertApprovedBy: null, hrApprovedBy: null }, analysis: { ...j.analysis, confirmedBy: null } };
  if (from === "description" || from === "interviews") out.match = { ...j.match, confirmedBy: null };
  if (from === "description") out.local = { ...j.local, approvedBy: null };
  return out;
};

/* ---------- 1. Job description ---------- */
export function DescriptionStep({ job, roles, meName, update, locked }: StepProps) {
  const d = job.description;
  const can = roles.includes("builder") && !locked;
  const latest = d.versions.at(-1);
  const managers = job.team.filter((m) => m.roles.includes("manager"));
  const [viewing, setViewing] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(""),
    [note, setNote] = useState(""),
    [notes, setNotes] = useState(""),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState("");
  const draft = useServerFn(draftJobDescription);
  const search = useServerFn(searchOccupations);
  const shown = viewing !== null ? d.versions[viewing] : latest;
  const sent = Boolean(job.review.requestedAt);

  function save(source: Job["description"]["source"]) {
    if (!text.trim()) return setMsg("The description is empty.");
    if (!note.trim()) return setMsg("Say what changed, so the history makes sense later.");
    update((j) => ({
      ...reopenFrom(j, "description"),
      description: { ...j.description, versions: [...j.description.versions, { at: now(), by: meName, text: text.trim(), note: note.trim() }], source, skipped: false, approvedBy: null },
      review: { ...j.review, requestedAt: null, approvedBy: null },
    }));
    setEditing(false);
    setViewing(null);
    setMsg("");
  }
  async function upload(file: File) {
    setMsg("");
    try {
      let content = "";
      if (/\.docx$/i.test(file.name)) {
        const mammoth = await import("mammoth");
        content = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
      } else if (/\.(txt|md|text)$/i.test(file.name) || file.type.startsWith("text/")) content = await file.text();
      else return setMsg("Upload a Word (.docx) or text file. For a PDF, copy the text and paste it in.");
      setText(content.trim());
      setNote(`Uploaded ${file.name}`);
      setEditing(true);
    } catch {
      setMsg("That file couldn't be read. Try pasting the text instead.");
    }
  }
  async function ai() {
    setBusy(true);
    setMsg("");
    try {
      const code = job.onet?.code ?? (await search({ data: { keyword: job.title } })).matches[0]?.code;
      if (!code) return setMsg("O*NET found nothing for this title, so there's nothing to draft from. Write it instead.");
      const r = await draft({ data: { code, title: job.title, organization: job.organization, notes, current: editing ? text : (latest?.text ?? "") } });
      setText(r.text);
      setNote(latest ? "Revised with AI, then reviewed" : "Drafted with AI, then reviewed");
      setEditing(true);
      if (r.notice) setMsg(r.notice);
    } catch {
      setMsg("The draft couldn't be made. Try again in a minute.");
    } finally {
      setBusy(false);
    }
  }
  function send() {
    if (!managers.length) return setMsg("Add the hiring manager to the hiring team first (on the right).");
    update((j) => ({ ...j, review: { ...j.review, requestedAt: now(), approvedBy: null, notes: [...j.review.notes, { by: meName, at: now(), text: `Sent version ${j.description.versions.length} for review.`, kind: "sent" }] } }));
  }

  if (d.skipped)
    return (
      <div className="flow-card">
        <Done>No job description. The job analysis starts from the expert interviews, with O*NET as the benchmark.</Done>
        {can && (
          <Button variant="outline" size="sm" onClick={() => update((j) => ({ ...j, description: { ...j.description, skipped: false } }))}>
            <Undo2 /> Add a job description after all
          </Button>
        )}
      </div>
    );

  return (
    <div className="grid gap-5">
      {!latest && !editing && (
        <div className="flow-card">
          <p className="mb-4">Start with the job description you use today, even if it's out of date. The hiring manager reviews it next, and the expert interviews fill in what it misses.</p>
          {can ? (
            <>
              <label className="flow-upload-hero">
                <FileUp />
                <strong>Upload the current job description</strong>
                <span>Word (.docx) or text file</span>
                <input type="file" accept=".docx,.txt,.md,text/plain" className="sr-only" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
              </label>
              <p className="text-sm text-muted-foreground mt-4 mb-2">No job description yet?</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => { setText(""); setNote("Written by hand"); setEditing(true); }}>
                  Paste or write one
                </Button>
                <Button variant="outline" size="sm" onClick={() => void ai()} disabled={busy}>
                  <Sparkles /> {busy ? "Drafting…" : "Draft one with AI"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => update((j) => ({ ...j, description: { ...j.description, skipped: true } }))}>
                  Skip: start from expert interviews
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">The person building the test uploads it.</p>
          )}
        </div>
      )}

      {editing && (
        <div className="flow-card">
          <h3 className="flow-h3">{latest ? `New version (${d.versions.length + 1})` : "First version"}</h3>
          <Textarea rows={16} value={text} onChange={(e) => setText(e.target.value)} aria-label="Job description" />
          <label className="block mt-3 text-sm">
            What changed?
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Added the travel requirement" />
          </label>
          <label className="block mt-3 text-sm">
            Notes for an AI revision (optional)
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <div className="flex flex-wrap gap-3 mt-4">
            <Button onClick={() => save(note.startsWith("Uploaded") ? "uploaded" : /AI/.test(note) ? "ai" : "written")}>Save version</Button>
            <Button variant="outline" onClick={() => void ai()} disabled={busy}>
              <Sparkles /> {busy ? "Working…" : "Improve with AI"}
            </Button>
            <Button variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {shown && !editing && (
        <div className="flow-card">
          <div className="flow-card-head">
            <p className="eyebrow">
              Version {viewing !== null ? viewing + 1 : d.versions.length} of {d.versions.length} · {shown.by} · {day(shown.at)}
            </p>
            {viewing === null && (job.review.approvedBy ? <Done>Approved by {job.review.approvedBy}</Done> : sent ? <span className="kit-pill kit-pill-wait">With the hiring manager</span> : null)}
          </div>
          <p className="text-sm text-muted-foreground mb-3">{shown.note}</p>
          <pre className="flow-doc">{shown.text}</pre>
          {can && viewing === null && (
            <div className="flex flex-wrap gap-3 mt-4">
              {!sent && (
                <Button onClick={send}>
                  <Send /> Send to {managers[0]?.name ?? "the hiring manager"} for review
                </Button>
              )}
              <Button variant="outline" onClick={() => { setText(shown.text); setNote(""); setEditing(true); }}>
                Revise
              </Button>
              <label className="flow-upload-btn">
                <FileUp className="size-4" /> Upload a new version
                <input type="file" accept=".docx,.txt,.md,text/plain" className="sr-only" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
              </label>
            </div>
          )}
          {can && sent && viewing === null && <p className="text-sm text-muted-foreground mt-3">Saving a new version sends it back for review.</p>}
        </div>
      )}

      {job.review.notes.length > 0 && !editing && <ReviewThread job={job} />}

      {d.versions.length > 1 && !editing && (
        <div className="flow-card">
          <p className="eyebrow mb-2">Version history</p>
          <ol className="flow-history">
            {d.versions.map((v, i) => (
              <li key={i}>
                <button type="button" className={viewing === i || (viewing === null && i === d.versions.length - 1) ? "is-on" : ""} onClick={() => setViewing(i === d.versions.length - 1 ? null : i)}>
                  Version {i + 1} · {v.by} · {day(v.at)}
                </button>
                <span className="text-sm text-muted-foreground"> {v.note}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {msg && <p className="kit-hint">{msg}</p>}
    </div>
  );
}

function ReviewThread({ job }: { job: Job }) {
  const label = { sent: "Sent", change: "Asked for changes", approve: "Approved" } as const;
  return (
    <div className="flow-card">
      <p className="eyebrow mb-2">Review history</p>
      <ol className="flow-thread">
        {job.review.notes.map((n, i) => (
          <li key={i} className={`is-${n.kind}`}>
            <strong>
              {label[n.kind]} · {n.by}
            </strong>{" "}
            <small>{day(n.at)}</small>
            <p>{n.text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ---------- 2. Manager review ---------- */
export function ReviewStep({ job, roles, meName, update, locked }: StepProps) {
  const [comment, setComment] = useState(""),
    [msg, setMsg] = useState("");
  const latest = job.description.versions.at(-1);
  const can = roles.includes("manager") && !locked && !job.review.approvedBy && Boolean(job.review.requestedAt);
  if (job.description.skipped) return <div className="flow-card"><p>There's no job description to review. The job analysis starts from the expert interviews.</p></div>;
  return (
    <div className="grid gap-5">
      {latest && (
        <div className="flow-card">
          <div className="flow-card-head">
            <p className="eyebrow">
              Version {job.description.versions.length} · {latest.by} · {day(latest.at)}
            </p>
            {job.review.approvedBy && <Done>Approved by {job.review.approvedBy}</Done>}
          </div>
          <pre className="flow-doc">{latest.text}</pre>
        </div>
      )}
      {can && (
        <div className="flow-card">
          <h3 className="flow-h3">Is this accurate for the job today?</h3>
          <p className="text-sm text-muted-foreground mb-3">Check the duties, what's required on day one, and anything missing or out of date. Your comments go to the person building the test.</p>
          <Textarea rows={4} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="e.g. We no longer do X; add Y; travel is closer to 25%." />
          <div className="flex flex-wrap gap-3 mt-3">
            <Button
              onClick={() =>
                update((j) => ({
                  ...j,
                  description: { ...j.description, approvedBy: meName },
                  review: { ...j.review, approvedBy: meName, notes: [...j.review.notes, { by: meName, at: now(), text: comment.trim() || "Accurate. Approved.", kind: "approve" }] },
                }))
              }
            >
              Approve
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                if (!comment.trim()) return setMsg("Say what should change.");
                update((j) => ({ ...j, review: { ...j.review, requestedAt: null, notes: [...j.review.notes, { by: meName, at: now(), text: comment.trim(), kind: "change" }] } }));
                setComment("");
                setMsg("");
              }}
            >
              Ask for changes
            </Button>
          </div>
          {msg && <p className="kit-hint">{msg}</p>}
        </div>
      )}
      {!can && !job.review.approvedBy && (
        <p className="kit-hint">
          {job.review.requestedAt ? "Waiting for the hiring manager's review." : "Changes were requested. The person building the test revises the job description in step 1 and sends it again."}
        </p>
      )}
      {job.review.notes.length > 0 && <ReviewThread job={job} />}
    </div>
  );
}

/* ---------- 3. Expert interviews ---------- */
export function InterviewsStep({ job, roles, meName, update, locked }: StepProps) {
  const ws = useWorkspace();
  const myId = ws.memberId(job);
  const builder = roles.includes("builder");
  const experts = job.team.filter((m) => m.roles.includes("expert"));
  const [open, setOpen] = useState<string | null>(null);
  const editable = (id: string) => !locked && !job.local.approvedBy && (id === myId || builder);
  const visible = builder ? experts : experts.filter((e) => e.id === myId);
  const done = interviewsDone(job);
  return (
    <div className="grid gap-5">
      <div className="flow-card">
        <h3 className="flow-h3">Interviews</h3>
        <p className="text-sm text-muted-foreground mb-3">
          The same {INTERVIEW_QUESTIONS.length} questions for every expert. Experts can answer on their own, or the analyst can interview them and type the answers. {done} of {experts.length} done; at least {MIN_INTERVIEWS} needed.
        </p>
        {!experts.length && <p className="kit-hint">Add job experts to the hiring team first (on the right).</p>}
        <ul className="flow-interviews">
          {visible.map((e) => {
            const iv = job.interviews[e.id];
            return (
              <li key={e.id}>
                <span>
                  <strong>{e.name}</strong>
                  <small>{iv?.done ? `Done ${day(iv.at)} · ${iv.mode === "analyst" ? `interviewed by ${iv.interviewer}` : "answered on their own"}` : iv ? "In progress" : "Not started"}</small>
                </span>
                <Button size="sm" variant={open === e.id ? "default" : "outline"} onClick={() => setOpen(open === e.id ? null : e.id)}>
                  {open === e.id ? "Close" : iv?.done || !editable(e.id) ? "View answers" : e.id === myId ? "Answer the questions" : `Interview ${e.name.split(" ")[0]}`}
                </Button>
              </li>
            );
          })}
        </ul>
      </div>
      {open && (
        <InterviewForm
          key={open}
          job={job}
          memberId={open}
          canEdit={editable(open)}
          mode={open === myId ? "self" : "analyst"}
          meName={meName}
          update={update}
          onClose={() => setOpen(null)}
        />
      )}
      {builder && <TaskList job={job} update={update} meName={meName} locked={locked} />}
      {!builder && job.local.approvedBy && <Done>Task list approved by {job.local.approvedBy}</Done>}
    </div>
  );
}

function InterviewForm({ job, memberId, canEdit, mode, meName, update, onClose }: { job: Job; memberId: string; canEdit: boolean; mode: Interview["mode"]; meName: string; update: StepProps["update"]; onClose: () => void }) {
  const existing = job.interviews[memberId];
  const person = job.team.find((m) => m.id === memberId)!;
  const [answers, setAnswers] = useState<Record<string, string>>(existing?.answers ?? {});
  const [msg, setMsg] = useState("");
  const answered = INTERVIEW_QUESTIONS.filter((q) => (answers[q.id] ?? "").trim().length > 5).length;
  const save = (finish: boolean) => {
    if (finish && answered < 4) return setMsg("Answer at least 4 of the questions before marking it done.");
    update((j) => ({
      ...j,
      interviews: {
        ...j.interviews,
        [memberId]: { memberId, mode, interviewer: mode === "analyst" ? meName : null, answers, done: finish || Boolean(existing?.done), at: now() },
      },
    }));
    setMsg(finish ? "" : "Saved.");
    if (finish) onClose();
  };
  return (
    <div className="flow-card">
      <h3 className="flow-h3">
        {person.name}
        {mode === "analyst" && canEdit ? ": you're interviewing" : ""}
      </h3>
      {mode === "analyst" && canEdit && <p className="text-sm text-muted-foreground mb-3">Ask each question as written, follow up for specifics, and type what they say. Leave out names of other people.</p>}
      <ol className="flow-questions">
        {INTERVIEW_QUESTIONS.map((q, i) => (
          <li key={q.id}>
            <p className="font-semibold">
              {i + 1}. {q.q}
            </p>
            <p className="text-sm text-muted-foreground">{q.hint}</p>
            {canEdit ? (
              <Textarea rows={3} value={answers[q.id] ?? ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} aria-label={q.q} />
            ) : (
              <p className="flow-answer">{answers[q.id] || "No answer."}</p>
            )}
          </li>
        ))}
      </ol>
      {canEdit && (
        <div className="flex flex-wrap gap-3 mt-4">
          <Button onClick={() => save(true)}>Mark interview done</Button>
          <Button variant="outline" onClick={() => save(false)}>
            Save for later
          </Button>
        </div>
      )}
      {msg && <p className="kit-hint">{msg}</p>}
    </div>
  );
}

function TaskList({ job, update, meName, locked }: { job: Job; update: StepProps["update"]; meName: string; locked: boolean }) {
  const extract = useServerFn(extractTasks);
  const [busy, setBusy] = useState(false),
    [msg, setMsg] = useState(""),
    [added, setAdded] = useState("");
  const tasks = job.local.tasks;
  const approved = Boolean(job.local.approvedBy);
  const can = !locked && !approved;
  const done = interviewsDone(job);
  async function build() {
    setBusy(true);
    setMsg("");
    try {
      const jd = job.description.versions.at(-1)?.text ?? "";
      const notes = Object.values(job.interviews)
        .filter((i) => i.done)
        .map((i) => INTERVIEW_QUESTIONS.map((q) => (i.answers[q.id] ? `${q.q}\n${i.answers[q.id]}` : "")).filter(Boolean).join("\n\n"))
        .join("\n\n---\n\n");
      const [a, b] = await Promise.all([
        jd ? extract({ data: { title: job.title, text: jd, source: "job description" } }) : Promise.resolve({ ai: true, notice: "", tasks: [] }),
        notes ? extract({ data: { title: job.title, text: notes, source: "expert interview notes" } }) : Promise.resolve({ ai: true, notice: "", tasks: [] }),
      ]);
      const list: LocalTask[] = [
        ...a.tasks.map((t) => ({ id: newId(), text: t.text, quote: t.quote, source: "description" as const })),
        ...b.tasks.map((t) => ({ id: newId(), text: t.text, quote: t.quote, source: "interview" as const })),
      ];
      update((j) => ({ ...j, local: { tasks: [...j.local.tasks.filter((t) => t.source === "added"), ...list], approvedBy: null } }));
      setMsg([a.notice, b.notice].filter(Boolean).join(" ") || "Review each task: edit the wording, remove duplicates, and add anything missing.");
    } catch {
      setMsg("The task list couldn't be drafted. Try again in a minute.");
    } finally {
      setBusy(false);
    }
  }
  const setTasks = (fn: (t: LocalTask[]) => LocalTask[]) => update((j) => ({ ...j, local: { ...j.local, tasks: fn(j.local.tasks) } }));
  const label = { description: "Job description", interview: "Interviews", added: "Added" } as const;
  return (
    <div className="flow-card">
      <div className="flow-card-head">
        <h3 className="flow-h3">The job's task list</h3>
        {approved && <Done>Approved by {job.local.approvedBy}</Done>}
      </div>
      <p className="text-sm text-muted-foreground mb-3">Task statements from the job description and the interviews. Each keeps the words it came from. This list, not O*NET, is the starting point for the rest of the job analysis.</p>
      {can && (
        <Button variant="outline" onClick={() => void build()} disabled={busy || (!job.description.versions.length && !done)}>
          <Sparkles /> {busy ? "Drafting task statements…" : tasks.length ? "Draft again from the sources" : "Draft the task list from the job description and interviews"}
        </Button>
      )}
      {tasks.length > 0 && (
        <ol className="flow-tasklist">
          {tasks.map((t) => (
            <li key={t.id}>
              {can ? (
                <Input value={t.text} onChange={(e) => setTasks((all) => all.map((x) => (x.id === t.id ? { ...x, text: e.target.value } : x)))} aria-label="Task statement" />
              ) : (
                <p>{t.text}</p>
              )}
              <small>
                {label[t.source]}
                {t.quote && t.source !== "added" ? `: “${t.quote}”` : ""}
              </small>
              {can && (
                <button type="button" aria-label="Remove task" onClick={() => setTasks((all) => all.filter((x) => x.id !== t.id))}>
                  <Trash2 className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
      {can && (
        <form
          className="flow-override-form mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (added.trim().length < 10) return;
            setTasks((all) => [...all, { id: newId(), text: added.trim(), quote: "", source: "added" }]);
            setAdded("");
          }}
        >
          <Input placeholder="Add a task the sources missed" value={added} onChange={(e) => setAdded(e.target.value)} />
          <Button type="submit" size="sm" variant="outline">
            <Plus /> Add
          </Button>
        </form>
      )}
      {msg && <p className="kit-hint">{msg}</p>}
      {!locked && (
        <div className="flex flex-wrap items-center gap-3 mt-4">
          {approved ? (
            <Button variant="ghost" size="sm" onClick={() => update((j) => ({ ...reopenFrom(j, "interviews"), local: { ...j.local, approvedBy: null } }))}>
              Reopen the task list
            </Button>
          ) : (
            <>
              <Button disabled={done < MIN_INTERVIEWS || tasks.length < 3} onClick={() => update((j) => ({ ...j, local: { ...j.local, approvedBy: meName } }))}>
                Approve the task list
              </Button>
              {(done < MIN_INTERVIEWS || tasks.length < 3) && (
                <span className="text-sm text-muted-foreground">
                  Needs {done < MIN_INTERVIEWS ? `${MIN_INTERVIEWS - done} more finished interview${MIN_INTERVIEWS - done === 1 ? "" : "s"}` : ""}
                  {done < MIN_INTERVIEWS && tasks.length < 3 ? " and " : ""}
                  {tasks.length < 3 ? "at least 3 tasks" : ""}.
                </span>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- shared: the job's O*NET profile and plan ---------- */
export function useProfile(job: Job) {
  const load = useServerFn(jobProfile);
  const [p, setP] = useState<JobProfile | null>(null),
    [error, setError] = useState("");
  const key = JSON.stringify([job.onet?.code, job.plan.answers]);
  useEffect(() => {
    if (!job.onet) return;
    let live = true;
    setError("");
    load({ data: { code: job.onet.code, answers: job.plan.answers } }).then(
      (r) => live && setP(r),
      () => live && setError("O*NET couldn't be loaded. Try again in a minute."),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { profile: p, error };
}

/* ---------- 4. O*NET match ---------- */
export function MatchStep({ job, roles, meName, update, locked }: StepProps) {
  const match = useServerFn(matchOnet);
  const reconcile = useServerFn(reconcileTasks);
  const search = useServerFn(searchOccupations);
  const builder = roles.includes("builder") && !locked;
  const tasks = job.local.tasks;
  const [cands, setCands] = useState<OnetCandidate[] | null>(null),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState(""),
    [q, setQ] = useState(job.title),
    [found, setFound] = useState<{ code: string; title: string }[]>([]);
  const [rec, setRec] = useState<{ onetTasks: { id: string; name: string }[]; pairs: Record<number, string | null>; notice: string } | null>(null);
  const confirmed = Boolean(job.match.confirmedBy);

  useEffect(() => {
    if (!job.onet || !tasks.length) return;
    let live = true;
    setRec(null);
    reconcile({ data: { code: job.onet.code, tasks: tasks.map((t) => t.text) } }).then(
      (r) => live && setRec(r),
      () => live && setMsg("The comparison with O*NET couldn't be loaded. Try again in a minute."),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.onet?.code, tasks.length]);

  const choose = (c: { code: string; title: string }) => update((j) => ({ ...reopenFrom(j, "match"), onet: { code: c.code, title: c.title }, match: { confirmedBy: null, excluded: [] } }));
  async function find() {
    setBusy(true);
    setMsg("");
    try {
      const r = await match({ data: { title: job.title, tasks: tasks.map((t) => t.text) } });
      setCands(r.candidates);
      if (r.notice) setMsg(r.notice);
      if (!job.onet && r.candidates[0]) choose(r.candidates[0]);
    } catch {
      setMsg("O*NET matching failed. Try again in a minute.");
    } finally {
      setBusy(false);
    }
  }
  const paired = new Set(Object.values(rec?.pairs ?? {}).filter(Boolean) as string[]);
  const both = tasks.map((t, i) => ({ t, o: rec?.onetTasks.find((x) => x.id === rec.pairs[i]) })).filter((x) => x.o);
  const onlyHere = tasks.filter((_, i) => rec && !rec.pairs[i]);
  const onlyOnet = rec?.onetTasks.filter((o) => !paired.has(o.id)) ?? [];
  const excluded = new Set(job.match.excluded);
  return (
    <div className="grid gap-5">
      <div className="flow-card">
        <div className="flow-card-head">
          <div>
            <p className="eyebrow">O*NET occupation</p>
            <p className="text-lg font-semibold">{job.onet ? `${job.onet.title} (${job.onet.code})` : "Not matched yet"}</p>
            <p className="text-sm text-muted-foreground">Matched from the job's own {tasks.length} tasks, not just its title.</p>
          </div>
          {confirmed && <Done>Confirmed by {job.match.confirmedBy}</Done>}
        </div>
        {builder && !confirmed && (
          <div className="mt-4 grid gap-3">
            <Button variant="outline" onClick={() => void find()} disabled={busy || tasks.length < 3}>
              {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} {busy ? "Comparing the tasks with O*NET…" : cands ? "Match again" : "Find the best O*NET matches"}
            </Button>
            {cands && (
              <ul className="flow-cands">
                {cands.map((c) => (
                  <li key={c.code}>
                    <button type="button" className={job.onet?.code === c.code ? "is-on" : ""} onClick={() => choose(c)}>
                      <strong>{c.title}</strong> <small>{c.code}</small>
                      <span className={`kit-pill kit-pill-${c.confidence === "high" ? "ok" : "wait"}`}>{c.confidence} confidence</span>
                      <span className="text-sm">{c.why}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <details>
              <summary className="text-sm underline cursor-pointer">Search O*NET yourself</summary>
              <div className="flex flex-wrap gap-2 mt-2">
                <Input value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" aria-label="Search O*NET" />
                <Button variant="outline" size="sm" onClick={() => void search({ data: { keyword: q } }).then((r) => setFound(r.matches.slice(0, 6)))}>
                  Search
                </Button>
              </div>
              <ul className="flow-matches">
                {found.map((m) => (
                  <li key={m.code}>
                    <button type="button" onClick={() => choose(m)}>
                      {m.title} <small>{m.code}</small>
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        )}
      </div>

      {job.onet && tasks.length > 0 && (
        <div className="flow-card">
          <h3 className="flow-h3">Your tasks compared with O*NET</h3>
          {!rec ? (
            <p className="quick-plan-loading">
              <Loader2 className="animate-spin" /> Lining up your tasks with O*NET's…
            </p>
          ) : (
            <div className="grid gap-5">
              {rec.notice && <p className="kit-hint">{rec.notice}</p>}
              <section>
                <p className="eyebrow">In both ({both.length}) · strong evidence</p>
                <ul className="flow-compare">
                  {both.map(({ t, o }) => (
                    <li key={t.id}>
                      {t.text}
                      <small>O*NET: {o!.name}</small>
                    </li>
                  ))}
                </ul>
              </section>
              <section>
                <p className="eyebrow">Only here ({onlyHere.length}) · company-specific work</p>
                <ul className="flow-compare">
                  {onlyHere.map((t) => (
                    <li key={t.id}>{t.text}</li>
                  ))}
                </ul>
              </section>
              <section>
                <p className="eyebrow">Only in O*NET ({onlyOnet.length}) · experts are asked whether these apply</p>
                <ul className="flow-compare">
                  {onlyOnet.map((o) => (
                    <li key={o.id} className={excluded.has(o.id) ? "is-out" : ""}>
                      {o.name}
                      {builder && !confirmed && (
                        <label className="text-sm">
                          <input
                            type="checkbox"
                            checked={excluded.has(o.id)}
                            onChange={(e) => update((j) => ({ ...j, match: { ...j.match, excluded: e.target.checked ? [...j.match.excluded, o.id] : j.match.excluded.filter((x) => x !== o.id) } }))}
                          />{" "}
                          Clearly doesn't apply here
                        </label>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </div>
      )}
      {msg && <p className="kit-hint">{msg}</p>}
      {builder && job.onet && (
        <div className="flex flex-wrap gap-3">
          {confirmed ? (
            <Button variant="ghost" size="sm" onClick={() => update((j) => ({ ...reopenFrom(j, "match"), match: { ...j.match, confirmedBy: null } }))}>
              Reopen the match
            </Button>
          ) : (
            <Button disabled={!rec} onClick={() => update((j) => ({ ...j, match: { ...j.match, confirmedBy: meName } }))}>
              Confirm the O*NET match
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- 5. Expert ratings ---------- */
export function AnalysisStep({ job, roles, meName, update, locked }: StepProps) {
  const ws = useWorkspace();
  const { profile, error } = useProfile(job);
  const myId = ws.memberId(job);
  const isExpert = roles.includes("expert") && Boolean(myId);
  const builder = roles.includes("builder");
  // What experts rate: the job's own tasks, O*NET tasks nobody ruled out, and O*NET's most important skills.
  const elements: OnetElement[] = useMemo(() => {
    const local = job.local.tasks.map((t) => ({ id: t.id, kind: "task", name: t.text, description: "", benchmark_importance: null }) as unknown as OnetElement);
    const onet = profile?.elements ?? [];
    const localWords = job.local.tasks.map((t) => t.text.toLowerCase());
    const onetTasks = onet
      .filter((e) => e.kind === "task" && !job.match.excluded.includes(e.id))
      .filter((e) => !localWords.some((w) => w.includes(e.name.toLowerCase().slice(0, 30))))
      .slice(0, 6);
    const skills = onet
      .filter((e) => e.kind !== "task" && (e.benchmark_importance ?? 0) >= 3.5)
      .sort((a, b) => (b.benchmark_importance ?? 0) - (a.benchmark_importance ?? 0))
      .slice(0, 10);
    return [...local, ...onetTasks, ...skills];
  }, [job.local.tasks, job.match.excluded, profile]);
  const mine: Rating[] = (job.analysis.ratings[myId ?? ""] ?? []).map((r) => ({ element_id: r.elementId, source_id: myId ?? "", applies: r.applies, importance: r.importance, frequency: 3, entry: r.dayOne, show: "test", date: r.at }));
  const summary = useMemo(() => ratingSummary(job), [job]);
  const experts = Object.values(job.analysis.ratings).filter((r) => r.length).length;
  const localIds = new Set(job.local.tasks.map((t) => t.id));
  const nameOf = (id: string) => elements.find((e) => e.id === id) ?? profile?.elements.find((e) => e.id === id);

  return (
    <div className="grid gap-5">
      {error && <p className="kit-hint">{error}</p>}
      {isExpert && (
        <div className="flow-card">
          <h3 className="flow-h3">Your ratings</h3>
          {!profile && job.onet ? (
            <p className="quick-plan-loading">
              <Loader2 className="animate-spin" /> Loading the job's tasks and skills…
            </p>
          ) : (
            <GuidedRatings
              elements={elements}
              ratings={mine}
              sourceName={meName}
              canEdit={!locked && !job.analysis.confirmedBy}
              onRate={(id, change) =>
                update((j) => {
                  const list = j.analysis.ratings[myId!] ?? [];
                  const prev = list.find((r) => r.elementId === id) ?? { elementId: id, importance: 3, dayOne: false, applies: true, at: now() };
                  const next = {
                    ...prev,
                    ...(change.importance !== undefined ? { importance: change.importance } : {}),
                    ...(change.entry !== undefined ? { dayOne: change.entry } : {}),
                    ...(change.applies !== undefined ? { applies: change.applies } : {}),
                    at: now(),
                  };
                  return { ...j, analysis: { ...j.analysis, ratings: { ...j.analysis.ratings, [myId!]: [...list.filter((r) => r.elementId !== id), next] } } };
                })
              }
            />
          )}
        </div>
      )}

      <div className="flow-card">
        <h3 className="flow-h3">Where the sources agree</h3>
        <p className="text-sm text-muted-foreground mb-3">
          {experts} expert{experts === 1 ? "" : "s"} rated so far. Each row shows where the task or skill came from and how the experts rated it.
        </p>
        {!summary.length ? (
          <p className="kit-hint">No ratings yet. Experts rate from this page or from My work.</p>
        ) : (
          <div className="packet-rubric-wrap">
            <table className="packet-table flow-table">
              <thead>
                <tr>
                  <th>Task or skill</th>
                  <th>From</th>
                  <th>Experts</th>
                  <th>Day one</th>
                </tr>
              </thead>
              <tbody>
                {summary
                  .sort((a, b) => b.mean - a.mean)
                  .map((s) => {
                    const e = nameOf(s.elementId);
                    const from = localIds.has(s.elementId) ? "This job's sources" : e?.kind === "task" ? "O*NET only" : `O*NET ${e?.benchmark_importance?.toFixed(1) ?? ""}`;
                    return (
                      <tr key={s.elementId}>
                        <td>{e?.name ?? s.elementId}</td>
                        <td>{from}</td>
                        <td>
                          {s.mean.toFixed(1)}
                          {!s.agree ? " · experts differ" : ""}
                        </td>
                        <td>
                          {s.dayOne} of {s.raters}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
        {builder && !locked && (
          <div className="flex flex-wrap items-center gap-3 mt-4">
            {job.analysis.confirmedBy ? (
              <>
                <Done>Confirmed by {job.analysis.confirmedBy}</Done>
                <Button variant="ghost" size="sm" onClick={() => update((j) => ({ ...j, analysis: { ...j.analysis, confirmedBy: null }, plan: { ...j.plan, approvedBy: null } }))}>
                  Reopen
                </Button>
              </>
            ) : (
              <>
                <Button disabled={experts < 2} onClick={() => update((j) => ({ ...j, analysis: { ...j.analysis, confirmedBy: meName } }))}>
                  Confirm the expert ratings
                </Button>
                {experts < 2 && <span className="text-sm text-muted-foreground">Needs ratings from at least 2 experts.</span>}
              </>
            )}
          </div>
        )}
        {!builder && job.analysis.confirmedBy && <Done>Confirmed by {job.analysis.confirmedBy}</Done>}
      </div>
    </div>
  );
}
