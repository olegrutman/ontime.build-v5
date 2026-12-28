/** The website's public address for links a person opens; the request's own host serves a browser no page. */
export function siteUrl(request: Request): string {
  return (process.env["LOVABLE_SITE_URL"] ?? new URL(request.url).origin).replace(/\/$/, "");
}
