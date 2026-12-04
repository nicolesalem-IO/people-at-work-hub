import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { draftSample, type DraftResult } from "@/lib/quick-plan.functions";
import { STAGE_LABEL, type Method, type MethodKind } from "@/lib/method-rules";
import { methodKey, type Job, type TeamRole } from "@/lib/workflow";
import { packetDemo } from "@/data/packet-demo";
import { kitCandidates } from "@/data/kit-demo";
import { useAdmin } from "./AdminProvider";
import { HiringPacket } from "./HiringPacket";
import { HrKit, ManagerKit, RaterKit, stage } from "./HiringKit";
import { useKit } from "./KitStore";
import { DecisionsFairness } from "./DecisionsFairness";
import { Criteria, DraftSections } from "./QuickPlan";
import { day, Done, useProfile, type StepProps } from "./JobAnalysisSteps";

const now = () => new Date().toISOString();

/* ---------- 6. Test plan ---------- */
const ADDABLE: { kind: MethodKind; label: string }[] = [
  { kind: "practical", label: "Hands-on practical" },
  { kind: "roleplay", label: "Live simulation (role-play)" },
  { kind: "work_sample", label: "Take-home skills assessment" },
  { kind: "timed_sample", label: "Timed skills assessment" },
  { kind: "sjt", label: "Situational judgment questions" },
  { kind: "knowledge", label: "Job knowledge check" },
  { kind: "license", label: "License check" },
];

export function finalMethods(job: Job, methods: Method[]) {
  const ov = job.plan.overrides;
  const kept = methods.filter((m) => {
    const last = ov.filter((o) => o.key === methodKey(m)).at(-1);
    return last?.decision !== "drop";
  });
  const added = ov.filter((o) => o.decision === "add" && !ov.some((x) => x.key === o.key && x.decision === "drop" && x.at > o.at));
  return { kept, added };
}

export function PlanStep({ job, roles, meName, update, locked }: StepProps) {
  const { profile, error } = useProfile(job);
  const can = (roles.includes("builder") || roles.includes("expert")) && !locked && !job.plan.approvedBy;
  const canAnswer = (roles.includes("builder") || roles.includes("hr")) && !locked && !job.plan.approvedBy;
  const [reason, setReason] = useState<Record<string, string>>({}),
    [addKind, setAddKind] = useState(""),
    [addReason, setAddReason] = useState(""),
    [msg, setMsg] = useState("");
  const plan = profile?.plan;
  const a = job.plan.answers;
  const setAnswer = (k: "license" | "volume", v: string) =>
    update((j) => {
      const answers = { ...j.plan.answers };
      if (k === "license") {
        if (v === "yes") answers.license = true;
        else if (v === "no") answers.license = false;
        else delete answers.license;
      } else {
        if (v === "high" || v === "low") answers.volume = v;
        else delete answers.volume;
      }
      return { ...j, plan: { ...j.plan, answers } };
    });
  const override = (m: { kind: MethodKind; label: string }, decision: "keep" | "drop" | "add", why: string) => {
    if (!why.trim()) return setMsg("A reason is required. It goes into the hiring record.");
    setMsg("");
    update((j) => ({ ...j, plan: { ...j.plan, overrides: [...j.plan.overrides, { key: methodKey(m), label: m.label, decision, reason: why.trim(), by: meName, at: now() }] } }));
  };

  if (!job.onet) return <p className="kit-hint">Match the job to O*NET in step 4 first.</p>;
  if (error) return <p className="kit-hint">{error}</p>;
  if (!plan)
    return (
      <p className="quick-plan-loading">
        <Loader2 className="animate-spin" /> Applying the 8 criteria to this job…
      </p>
    );
  const { added } = finalMethods(job, plan.methods);
  return (
    <div className="grid gap-5">
      <div className="flow-card">
        <h3 className="flow-h3">Questions that change the plan</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm">
            Does this job need a license or certificate?
            <select className="flow-select block mt-1" disabled={!canAnswer} value={a.license === true ? "yes" : a.license === false ? "no" : ""} onChange={(e) => setAnswer("license", e.target.value)}>
              <option value="">Not sure yet</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </label>
          <label className="text-sm">
            Applicants per opening
            <select className="flow-select block mt-1" disabled={!canAnswer} value={a.volume ?? ""} onChange={(e) => setAnswer("volume", e.target.value)}>
              <option value="">Not sure yet</option>
              <option value="high">Many (about 50 or more)</option>
              <option value="low">Few</option>
            </select>
          </label>
        </div>
        <p className="text-sm mt-3">
          <strong>How the work is done:</strong> {plan.modeSummary.charAt(0).toLowerCase() + plan.modeSummary.slice(1)}.
        </p>
      </div>

      <div className="flow-card">
        <h3 className="flow-h3">The test plan</h3>
        <ol className="quick-plan-parts">
          {plan.methods.map((m) => {
            const k = methodKey(m);
            const history = job.plan.overrides.filter((o) => o.key === k);
            const last = history.at(-1);
            const dropped = last?.decision === "drop";
            return (
              <li key={k} className={dropped ? "flow-dropped" : ""}>
                <div className="quick-plan-part-head">
                  <span>
                    <span className="method-stage">{STAGE_LABEL[m.stage]}</span>
                    <strong>{m.label}</strong>
                  </span>
                  <span className={`kit-pill kit-pill-${dropped ? "wait" : last?.decision === "keep" ? "ok" : m.status === "consider" || m.status === "confirm" ? "wait" : "ok"}`}>
                    {dropped ? "Dropped" : last?.decision === "keep" ? "Confirmed" : m.status === "required" ? "Required" : m.status === "recommended" ? "Recommended" : m.status === "consider" ? "Consider" : "Experts confirm"}
                  </span>
                </div>
                <p className="text-sm mt-1">
                  {m.delivery} · {m.time}
                </p>
                <ul className="method-because">
                  {m.because.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
                {history.map((o, i) => (
                  <p key={i} className="flow-override">
                    {o.decision === "drop" ? "Dropped" : "Kept"} by {o.by}, {day(o.at)}: {o.reason}
                  </p>
                ))}
                {can && (
                  <div className="flow-override-form">
                    <Input placeholder="Reason (required)" value={reason[k] ?? ""} onChange={(e) => setReason({ ...reason, [k]: e.target.value })} />
                    {dropped ? (
                      <Button size="sm" variant="outline" onClick={() => override(m, "keep", reason[k] ?? "")}>
                        Restore
                      </Button>
                    ) : (
                      <>
                        <Button size="sm" variant="outline" onClick={() => override(m, "keep", reason[k] ?? "")}>
                          Confirm
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => override(m, "drop", reason[k] ?? "")}>
                          Drop
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
          {added.map((o) => (
            <li key={o.key + o.at}>
              <div className="quick-plan-part-head">
                <span>
                  <span className="method-stage">Added</span>
                  <strong>{o.label}</strong>
                </span>
                <span className="kit-pill kit-pill-ok">Added by experts</span>
              </div>
              <p className="flow-override">
                Added by {o.by}, {day(o.at)}: {o.reason}
              </p>
            </li>
          ))}
        </ol>
        {can && (
          <div className="flow-override-form mt-4">
            <select className="flow-select" value={addKind} onChange={(e) => setAddKind(e.target.value)} aria-label="Method to add">
              <option value="">Add a method…</option>
              {ADDABLE.filter((x) => !plan.methods.some((m) => m.kind === x.kind)).map((x) => (
                <option key={x.kind} value={x.kind}>
                  {x.label}
                </option>
              ))}
            </select>
            <Input placeholder="Reason (required)" value={addReason} onChange={(e) => setAddReason(e.target.value)} />
            <Button
              size="sm"
              variant="outline"
              disabled={!addKind}
              onClick={() => {
                const x = ADDABLE.find((y) => y.kind === addKind)!;
                override(x, "add", addReason);
                if (addReason.trim()) {
                  setAddKind("");
                  setAddReason("");
                }
              }}
            >
              Add
            </Button>
          </div>
        )}
        {msg && <p className="kit-hint">{msg}</p>}
      </div>

      <Criteria mp={plan} />

      <div className="flex flex-wrap items-center gap-3">
        {job.plan.approvedBy ? (
          <>
            <Done>Plan approved by {job.plan.approvedBy}</Done>
            {roles.includes("builder") && !locked && (
              <Button variant="ghost" size="sm" onClick={() => update((j) => ({ ...j, plan: { ...j.plan, approvedBy: null }, test: { expertApprovedBy: null, hrApprovedBy: null } }))}>
                Reopen
              </Button>
            )}
          </>
        ) : (
          roles.includes("builder") && !locked && <Button onClick={() => update((j) => ({ ...j, plan: { ...j.plan, approvedBy: meName } }))}>Approve the test plan</Button>
        )}
      </div>
    </div>
  );
}

/* ---------- 7. Hiring test ---------- */
export function TestStep({ job, roles, meName, update, locked }: StepProps) {
  const draft = useServerFn(draftSample);
  const [assessment, setAssessment] = useState<DraftResult | null>(null),
    [interview, setInterview] = useState<DraftResult | null>(null);
  const { profile } = useProfile(job);
  useEffect(() => {
    if (job.kit || !job.onet || locked) return;
    let live = true;
    const fail = (): DraftResult => ({ ai: false, notice: "The draft couldn't be loaded. Try again in a minute." });
    const own = { title: job.title, tasks: job.local.tasks.map((t) => t.text) };
    draft({ data: { code: job.onet.code, part: "assessment", ...own } }).then((r) => live && setAssessment(r), () => live && setAssessment(fail()));
    draft({ data: { code: job.onet.code, part: "interview", ...own } }).then((r) => live && setInterview(r), () => live && setInterview(fail()));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.onet?.code, job.kit, locked]);
  const main = profile?.plan?.methods.find((m) => m.stage === "main" && ["practical", "roleplay", "work_sample", "timed_sample"].includes(m.kind));
  const changes = job.plan.overrides.filter((o) => o.decision !== "keep");
  const t = job.test;
  return (
    <div className="grid gap-5">
      <div className="flow-card">
        <h3 className="flow-h3">Approvals</h3>
        <p className="text-sm text-muted-foreground mb-3">An expert checks the test against the real job; HR checks fairness, accommodations and instructions. Both are needed before candidates get links.</p>
        <div className="flex flex-wrap items-center gap-4">
          {t.expertApprovedBy ? (
            <Done>Expert: {t.expertApprovedBy}</Done>
          ) : roles.includes("expert") && !locked ? (
            <Button onClick={() => update((j) => ({ ...j, test: { ...j.test, expertApprovedBy: meName } }))}>Approve as job expert</Button>
          ) : (
            <span className="text-sm">Waiting for a job expert</span>
          )}
          {t.hrApprovedBy ? (
            <Done>HR: {t.hrApprovedBy}</Done>
          ) : roles.includes("hr") && !locked ? (
            <Button onClick={() => update((j) => ({ ...j, test: { ...j.test, hrApprovedBy: meName } }))}>Approve as HR</Button>
          ) : (
            <span className="text-sm">Waiting for HR</span>
          )}
        </div>
        {changes.length > 0 && (
          <div className="mt-4">
            <p className="eyebrow">Changes from the test plan</p>
            <ul className="method-because">
              {changes.map((o, i) => (
                <li key={i}>
                  {o.decision === "drop" ? "Dropped" : "Added"}: {o.label}. {o.reason}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {job.kit ? (
        <>
          <div className="packet-toolbar">
            <p className="text-muted-foreground">The approved hiring team packet for this job.</p>
            <Button onClick={() => window.print()}>
              <Printer /> Print or save as PDF
            </Button>
          </div>
          <HiringPacket data={packetDemo} />
        </>
      ) : locked ? null : (
        <DraftSections assessment={assessment} interview={interview} mainLabel={(main?.label ?? "skills assessment").toLowerCase()} numbered={false} />
      )}
    </div>
  );
}

/* ---------- 8. Candidates ---------- */
export function CandidatesStep({ job, roles, update, locked }: StepProps) {
  const isHr = roles.includes("hr") && !locked;
  const [name, setName] = useState(""),
    [email, setEmail] = useState("");
  if (job.kit) return <KitCandidates roles={roles} />;
  return (
    <div className="grid gap-5">
      {isHr && (
        <form
          className="flow-card flow-override-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            update((j) => ({ ...j, candidates: [...j.candidates, { id: crypto.randomUUID(), name: name.trim(), email: email.trim(), addedAt: now() }] }));
            setName("");
            setEmail("");
          }}
        >
          <Input placeholder="Candidate name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit">Add candidate</Button>
        </form>
      )}
      <div className="flow-card">
        {!job.candidates.length ? (
          <p className="kit-hint">No candidates yet.</p>
        ) : (
          <table className="packet-table flow-table">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Added</th>
                <th>Test link</th>
              </tr>
            </thead>
            <tbody>
              {job.candidates.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.name}</strong>
                    <br />
                    <small>{c.email}</small>
                  </td>
                  <td>{day(c.addedAt)}</td>
                  <td>Sent when your database is connected</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function KitCandidates({ roles }: { roles: TeamRole[] }) {
  const kit = useKit();
  const seesNames = roles.includes("hr") || roles.includes("manager") || roles.includes("builder");
  return (
    <div className="flow-card">
      <table className="packet-table flow-table">
        <thead>
          <tr>
            <th>Candidate</th>
            <th>Applied</th>
            <th>Where they are</th>
          </tr>
        </thead>
        <tbody>
          {kitCandidates.map((c) => {
            const s = stage(c, kit.sheets, kit.decisions);
            return (
              <tr key={c.id}>
                <td>
                  <strong>{seesNames ? c.name : c.id}</strong>
                  {seesNames && (
                    <>
                      <br />
                      <small>{c.id}</small>
                    </>
                  )}
                </td>
                <td>{c.appliedAt}</td>
                <td>{s.label}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!seesNames && <p className="kit-hint">Raters see candidate numbers only, so scoring stays blind.</p>}
    </div>
  );
}

/* ---------- 9. Scoring ---------- */
export function ScoringStep({ job, roles, locked }: StepProps) {
  const team = useAdmin();
  const me = team.person;
  const views = [
    ...(roles.includes("rater") ? (["rater"] as const) : []),
    ...(roles.includes("manager") ? (["manager"] as const) : []),
    ...(roles.includes("hr") ? (["hr"] as const) : []),
  ];
  const [view, setView] = useState<(typeof views)[number] | null>(null);
  const active = view && views.includes(view as never) ? view : views[0];
  if (!job.kit || locked)
    return (
      <div className="flow-card">
        <p>Scoring opens when candidates submit their tests. Raters practice on sample answers first, then score blind against the written guide.</p>
      </div>
    );
  if (!me || !active)
    return (
      <div className="flow-card">
        <p>Scoring is done by the raters, the hiring manager and HR. Switch to one of them with “Viewing as” to see their part.</p>
      </div>
    );
  const label = { rater: "Score as a rater", manager: "Live exercise and interview", hr: "Round overview" } as const;
  return (
    <div className="grid gap-4">
      {views.length > 1 && (
        <div className="kit-tabs" role="tablist">
          {views.map((v) => (
            <button key={v} role="tab" aria-selected={active === v} className={active === v ? "is-on" : ""} onClick={() => setView(v)}>
              {label[v]}
            </button>
          ))}
        </div>
      )}
      {active === "rater" && <RaterKit key={me.id} me={me} />}
      {active === "manager" && <ManagerKit key={me.id} me={me} />}
      {active === "hr" && <HrKit />}
    </div>
  );
}

/* ---------- 10. Decision & fairness ---------- */
export function DecisionStep({ job, locked }: StepProps) {
  if (!job.kit || locked)
    return (
      <div className="flow-card">
        <p>Once candidates are scored, the hiring manager records each decision with a reason, and HR checks pass rates across groups.</p>
      </div>
    );
  return <DecisionsFairness />;
}
