import { redirectToReplyStudio } from '@/lib/social-landing';

export function GET(request: Request) {
  return redirectToReplyStudio(request);
}
