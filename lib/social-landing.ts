/** Preserve campaign parameters without guessing that a direct visit came from a platform. */
export function replyLandingUrl(requestUrl: string): URL {
  const source = new URL(requestUrl);
  const destination = new URL('/tiktok', source.origin);
  destination.search = source.search;
  return destination;
}

export function redirectToReplyStudio(request: Request): Response {
  return Response.redirect(replyLandingUrl(request.url), 307);
}
