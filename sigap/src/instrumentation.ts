/**
 * Next.js instrumentation hook.
 *
 * Starts the in-process scheduled-scan tick on the Node runtime only. It does
 * nothing during the production build phase (static generation must not touch
 * the database) and is a no-op on the Edge runtime.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // The build runs the app to collect page data; the database must not be
  // touched and no timer may be armed during that pass.
  if ((process.env.NEXT_PHASE ?? "").includes("build")) return;

  const { startScheduler } = await import("./lib/scanner/scheduler");
  startScheduler();
}