import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useAdmin } from "./AdminProvider";

/** Where the demo starts: pick whose view to see. Everything here is fictional. */
const VIEWS = [
  { id: "nicole", who: "Nicole · I-O psychologist", title: "Run the job analysis", text: "Upload the current job description, interview the experts, match O*NET, and build the hiring test." },
  { id: "elena", who: "Elena · Hiring manager", title: "Review the job description", text: "Check the uploaded job description is accurate, then approve it or ask for changes." },
  { id: "priya", who: "Priya · Job expert", title: "Answer interviews, rate the job", text: "Answer six questions about the real work, then rate what's needed on day one." },
  { id: "maya", who: "Maya · HR", title: "Run the hire", text: "Approve the test, add candidates, settle rater disagreements and check fairness." },
  { id: "lena", who: "Lena · Rater", title: "Score candidates", text: "Practice on sample answers first, then score anonymous work against written standards." },
  { id: "daniel", who: "Daniel · Hiring manager", title: "Interview and decide", text: "Run the live exercise and interview, then record each decision with a reason." },
] as const;

export function DemoStart() {
  const team = useAdmin();
  const navigate = useNavigate();
  return (
    <section className="demo-start">
      <header className="demo-start-hero">
        <p className="eyebrow text-pink-ink">Demo · fictional company, fictional candidates</p>
        <h1>
          See a hire from every seat<span className="title-period">.</span>
        </h1>
        <p>
          Northwind, a made-up company, is hiring two jobs: a Learning &amp; Development Specialist (being scored now) and a
          Client Onboarding Project Manager (just starting: the job description is with the hiring manager). These are the
          same screens as the real product. Pick a person to see their work. You can switch people any time from the bar
          at the top, and nothing here leaves this browser.
        </p>
      </header>
      <div className="demo-start-grid">
        {VIEWS.map((v, n) => (
          <button
            key={v.id}
            type="button"
            className="demo-start-card"
            onClick={() => {
              team.setDemoId(v.id);
              void navigate({ to: "/demo/work" });
            }}
          >
            <span className="demo-start-number">{String(n + 1).padStart(2, "0")}</span>
            <span className="eyebrow">{v.who}</span>
            <strong>{v.title}</strong>
            <span className="demo-start-text">{v.text}</span>
            <span className="demo-start-go">
              Open <ArrowRight size={16} />
            </span>
          </button>
        ))}
      </div>
      <p className="demo-start-foot">
        Ready to use it for a real job? <Link to="/onboarding">Build a hiring test</Link>.
      </p>
    </section>
  );
}
