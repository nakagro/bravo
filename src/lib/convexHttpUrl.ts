/** Base URL of the Convex HTTP routes (/api/...) for the backend this build points at. */
export function convexHttpBaseUrl(): string {
  const convexUrl: string = import.meta.env.VITE_CONVEX_URL || "";
  if (convexUrl.includes(".cloud")) return convexUrl.replace(".cloud", ".site");
  if (convexUrl) return convexUrl.replace(/\/$/, "") + "/http";
  return window.location.origin;
}
