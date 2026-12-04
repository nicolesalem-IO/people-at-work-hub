import { newJob, type ExpertRating, type Job, type Member } from "@/lib/workflow";

// Fictional demo workspace. Two jobs at different points in the same workflow the real product uses:
// an L&D Specialist hire that's being scored, and an Onboarding Project Manager hire that's just starting.
// Every company, product and person here is made up.

const at = (d: string) => `${d}T15:00:00.000Z`;

const ldTeam: Member[] = [
  { id: "nicole", name: "Nicole", email: "nicole@example.test", roles: ["builder"] },
  { id: "maya", name: "Maya Chen", email: "maya@example.test", roles: ["hr"] },
  { id: "daniel", name: "Daniel Okafor", email: "daniel@example.test", roles: ["manager", "expert"] },
  { id: "priya", name: "Priya Shah", email: "priya@example.test", roles: ["expert"] },
  { id: "lena", name: "Lena Park", email: "lena@example.test", roles: ["rater"] },
  { id: "sam", name: "Sam Ortiz", email: "sam@example.test", roles: ["rater"] },
];

const r = (elementId: string, importance: number, dayOne: boolean, d = "2026-10-14"): ExpertRating => ({ elementId, importance, dayOne, applies: true, at: at(d) });

const LD_DESCRIPTION = `Learning & Development Specialist, Northwind Health (Patient Access)

About the job
You design and run short, practical training for our 40 schedulers and patient access staff, and check that it changes how they work.

What you'll do
- Find out what staff need to learn, using audit results, supervisor input and call data.
- Design short training sessions with clear goals, hands-on practice and a check at the end.
- Run sessions in person and online, often in 15–30 minute blocks so phones stay covered.
- Measure whether training worked (audit accuracy, time to route requests) and revise it.
- Keep training materials and job aids up to date when policies change.

What you need on day one
- Experience designing and delivering workplace training.
- Clear writing and speaking for staff with different backgrounds.
- Comfort using simple data to judge whether training worked.`;

const ld: Job = {
  ...newJob({ id: "demo-ld", title: "Learning & Development Specialist", organization: "Northwind Health", onet: { code: "13-1151.00", title: "Training and Development Specialists" }, team: ldTeam, now: at("2026-10-01"), fictional: true }),
  kit: true,
  description: {
    versions: [
      { at: at("2026-10-02"), by: "Nicole", text: LD_DESCRIPTION.replace("in 15–30 minute blocks so phones stay covered", "in person"), note: "Uploaded the current posting." },
      { at: at("2026-10-06"), by: "Nicole", text: LD_DESCRIPTION, note: "Added short sessions and the measures supervisors use, after Priya's review." },
    ],
    source: "uploaded",
    skipped: false,
    approvedBy: "Daniel Okafor",
  },
  review: {
    requestedAt: at("2026-10-02"),
    approvedBy: "Daniel Okafor",
    notes: [
      { by: "Nicole", at: at("2026-10-02"), text: "Sent for review.", kind: "sent" },
      { by: "Daniel Okafor", at: at("2026-10-04"), text: "Sessions are 15–30 minutes now so phones stay covered. Please add that, and the audit measures we use.", kind: "change" },
      { by: "Nicole", at: at("2026-10-06"), text: "Sent version 2 for review.", kind: "sent" },
      { by: "Daniel Okafor", at: at("2026-10-07"), text: "Accurate. Approved.", kind: "approve" },
    ],
  },
  interviews: {
    priya: {
      memberId: "priya",
      mode: "analyst",
      interviewer: "Nicole",
      done: true,
      at: at("2026-10-09"),
      answers: {
        week: "Mostly building short sessions and job aids from audit findings, then running them in 20-minute huddles. About a day a week checking audit results with supervisors.",
        critical: "Getting the routing rules right. If schedulers learn the wrong rule, referrals go to the wrong clinic and patients wait weeks.",
        excellent: "Our best trainer watched calls before designing anything, built practice from real call types, and checked audits two weeks later.",
        struggle: "Someone built a 90-minute slide deck nobody finished. No practice, no check afterward.",
        dayone: "Design a short session with real practice on day one. Our scheduling system and policies can be learned in the first month.",
        tools: "PowerPoint or similar, our LMS, Excel for audit data. No certification needed.",
      },
    },
    daniel: {
      memberId: "daniel",
      mode: "self",
      interviewer: null,
      done: true,
      at: at("2026-10-10"),
      answers: {
        week: "Training new hires in cohorts, refreshers when policies change, and coaching supervisors on reinforcing skills.",
        critical: "Measuring whether training worked. We need audit accuracy and time-to-route to improve.",
        excellent: "Explains a confusing policy in plain words and makes people practice until they get it right.",
        struggle: "Trainers who read slides instead of checking understanding.",
        dayone: "Run a session and handle a confused learner. Our metrics dashboard can be learned.",
        tools: "Excel, our LMS, Teams for remote sessions.",
      },
    },
  },
  local: {
    approvedBy: "Nicole",
    tasks: [
      { id: "ld-t1", text: "Finds out what staff need to learn, using audit results, supervisor input and call data.", source: "description", quote: "using audit results, supervisor input and call data" },
      { id: "ld-t2", text: "Designs short training sessions with clear goals, hands-on practice and a check at the end.", source: "description", quote: "Design short training sessions with clear goals" },
      { id: "ld-t3", text: "Runs 15–30 minute sessions in person and online so phones stay covered.", source: "description", quote: "often in 15–30 minute blocks" },
      { id: "ld-t4", text: "Measures whether training worked, using audit accuracy and time to route requests, and revises it.", source: "interview", quote: "Measuring whether training worked" },
      { id: "ld-t5", text: "Builds practice from real call types after observing calls.", source: "interview", quote: "watched calls before designing anything" },
      { id: "ld-t6", text: "Updates training materials and job aids when policies change.", source: "description", quote: "Keep training materials and job aids up to date" },
    ],
  },
  match: { confirmedBy: "Nicole", excluded: [] },
  analysis: {
    ratings: {
      priya: [r("2.B.1.e", 5, true), r("2.A.1.d", 4, true), r("2.C.6", 5, true), r("2.A.2.c", 4, true), r("94", 5, true), r("20475", 4, false), r("19559", 3, false)],
      daniel: [r("2.B.1.e", 5, true, "2026-10-15"), r("2.A.1.d", 5, true, "2026-10-15"), r("2.C.6", 4, true, "2026-10-15"), r("2.A.2.c", 4, true, "2026-10-15"), r("94", 5, true, "2026-10-15"), r("20475", 3, false, "2026-10-15"), r("19559", 4, false, "2026-10-15")],
    },
    confirmedBy: "Nicole",
  },
  plan: {
    answers: { volume: "low", license: false },
    overrides: [
      { key: "roleplay:Live exercise (role-play or teach-back)", label: "Live exercise (role-play or teach-back)", decision: "keep", reason: "Run it as a 10-minute teach-back: trainers teach a new skill to a confused learner, which is the core of this job.", by: "Priya Shah", at: at("2026-10-20") },
      { key: "aptitude:Verbal reasoning test", label: "Verbal reasoning test", decision: "drop", reason: "The written skills assessment already shows reading and writing at the level this job needs.", by: "Priya Shah", at: at("2026-10-20") },
    ],
    approvedBy: "Nicole",
  },
  test: { expertApprovedBy: "Priya Shah", hrApprovedBy: "Maya Chen" },
};

const pmTeam: Member[] = [
  { id: "nicole", name: "Nicole", email: "nicole@example.test", roles: ["builder"] },
  { id: "maya", name: "Maya Chen", email: "maya@example.test", roles: ["hr"] },
  { id: "elena", name: "Elena Ruiz", email: "elena@example.test", roles: ["manager", "expert"] },
  { id: "jordan", name: "Jordan Lee", email: "jordan@example.test", roles: ["expert"] },
  { id: "lena", name: "Lena Park", email: "lena@example.test", roles: ["rater"] },
  { id: "sam", name: "Sam Ortiz", email: "sam@example.test", roles: ["rater"] },
];

// Written for the demo. Fictional company and products.
const PM_DESCRIPTION = `Client Onboarding Project Manager, Northwind Financial (Workplace Equity Services)

About the team
Northwind Financial's Workplace Equity Services team runs employee stock plans for corporate clients on our EquityDesk platform. The onboarding team moves each new client from signed contract to live plan.

About the job
You lead several client onboarding projects at once, from kickoff to go-live. You are each client's main contact during onboarding and the link between the client and our internal teams.

What you'll do
- Act as the main contact for assigned corporate clients during onboarding, keeping things friendly but on schedule.
- Gather the client's plan rules and requirements, and pass them clearly to our implementation specialists and engineers.
- Build project plans and timelines with clients and internal teams, and hold everyone to the dates.
- Direct the work of team members on each project and handle several projects with little supervision.
- Run regular project reviews to check schedule, risks and open issues.
- Report status to managers, leadership and the client.
- Check that project and client data is complete and correct, and lead fixes when it isn't.
- Resolve issues and disagreements with clients, vendors and internal teams, and escalate early and tactfully when needed.

What you'll bring
- 2+ years in equity compensation, stock plan administration or financial services.
- Experience managing client relationships with large companies.
- Knowledge of project management: scope, schedules, resources, risks and communication.
- Clear writing and speaking with clients and colleagues at every level.
- Good judgment under tight deadlines.
- Preferred: PMP or progress toward it; Certified Equity Professional (CEP); experience with equity administration software, Salesforce or Jira.
- Up to 10% travel.`;

const pm: Job = {
  ...newJob({ id: "demo-pm", title: "Client Onboarding Project Manager", organization: "Northwind Financial", onet: null, team: pmTeam, now: at("2026-11-30"), fictional: true }),
  description: {
    versions: [{ at: at("2026-11-30"), by: "Nicole", note: "Uploaded the current posting.", text: PM_DESCRIPTION }],
    source: "uploaded",
    skipped: false,
    approvedBy: null,
  },
  review: { requestedAt: at("2026-11-30"), approvedBy: null, notes: [{ by: "Nicole", at: at("2026-11-30"), text: "Sent for review. Is this accurate for the job today?", kind: "sent" }] },
};

export const demoJobs = (): Job[] => [ld, pm].map((j) => structuredClone(j));
