import { describe, expect, it } from "vitest";
import { demoJobs } from "@/data/workflow-demo";
import { currentStep, newJob, stepStates, tasksFor, type Job } from "@/lib/workflow";

const base = (): Job =>
  newJob({
    id: "j1",
    title: "Client Onboarding Project Manager",
    organization: "Acme",
    onet: null,
    team: [
      { id: "b", name: "Bea", email: "b@x.test", roles: ["builder"] },
      { id: "m", name: "Max", email: "m@x.test", roles: ["manager", "expert"] },
      { id: "e", name: "Eli", email: "e@x.test", roles: ["expert"] },
      { id: "h", name: "Hal", email: "h@x.test", roles: ["hr"] },
      { id: "r", name: "Ria", email: "r@x.test", roles: ["rater"] },
    ],
    now: "2026-12-03T00:00:00Z",
  });
const at = "2026-12-03T00:00:00Z";
const interview = (id: string) => ({ memberId: id, mode: "self" as const, interviewer: null, answers: { week: "Lots of work" }, done: true, at });

describe("job analysis starts from the company's own sources", () => {
  it("starts at the job description with everything after it locked", () => {
    expect(currentStep(base()).id).toBe("description");
    expect(stepStates(base()).filter((x) => x.locked)).toHaveLength(9);
  });
  it("the job description goes to the hiring manager before expert interviews", () => {
    const j = base();
    j.description.versions.push({ at, by: "Bea", text: "JD", note: "Uploaded" });
    expect(currentStep(j).id).toBe("description");
    j.review.requestedAt = at;
    expect(currentStep(j).id).toBe("review");
    expect(tasksFor("m", j)[0]).toMatchObject({ title: "Review the job description", locked: false });
    j.review.approvedBy = "Max";
    expect(currentStep(j).id).toBe("interviews");
  });
  it("O*NET comes after the interviews and the approved task list", () => {
    const j = base();
    j.description.skipped = true;
    expect(currentStep(j).id).toBe("interviews");
    j.interviews = { m: interview("m") };
    expect(stepStates(j).find((s) => s.id === "match")!.needs).toMatch(/At least 2 experts/);
    j.interviews["e"] = interview("e");
    j.local = { tasks: [{ id: "t", text: "Leads project reviews", source: "description", quote: "" }], approvedBy: "Bea" };
    expect(currentStep(j).id).toBe("match");
    j.onet = { code: "13-1082.00", title: "Project Management Specialists" };
    j.match.confirmedBy = "Bea";
    expect(currentStep(j).id).toBe("analysis");
  });
  it("gives each person only their tasks", () => {
    const j = base();
    expect(tasksFor("b", j)[0]).toMatchObject({ step: "description", locked: false });
    expect(tasksFor("e", j)[0]).toMatchObject({ title: "Answer the job interview questions", locked: true });
    expect(tasksFor("r", j).map((t) => t.step)).toEqual(["scoring"]);
    expect(tasksFor("nobody", j)).toEqual([]);
  });
  it("the test needs both an expert and HR approval", () => {
    const j = base();
    j.description.skipped = true;
    j.local.approvedBy = "Bea";
    j.onet = { code: "13-1082.00", title: "PM" };
    j.match.confirmedBy = "Bea";
    j.analysis.confirmedBy = "Bea";
    j.plan.approvedBy = "Bea";
    j.test.expertApprovedBy = "Eli";
    expect(currentStep(j).id).toBe("test");
    j.test.hrApprovedBy = "Hal";
    expect(currentStep(j).id).toBe("candidates");
  });
  it("the demo shows one job being scored and one waiting on the hiring manager", () => {
    const [ld, pm] = demoJobs();
    expect(currentStep(ld!, { candidates: 5, scored: 2, decided: 0 }).id).toBe("scoring");
    expect(currentStep(pm!).id).toBe("review");
    expect(tasksFor("elena", pm!)[0]).toMatchObject({ title: "Review the job description", locked: false });
    expect(tasksFor("jordan", pm!)[0]).toMatchObject({ title: "Answer the job interview questions", locked: true });
  });
});
