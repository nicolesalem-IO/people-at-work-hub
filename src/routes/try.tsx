import { createFileRoute, redirect } from "@tanstack/react-router";

// The O*NET-only quick plan was retired: a job analysis now starts from the company's own job description.
export const Route = createFileRoute("/try")({
  beforeLoad: () => {
    throw redirect({ to: "/demo", statusCode: 301 });
  },
});
