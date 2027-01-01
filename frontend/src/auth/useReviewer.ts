import { useSession } from './session'

/** Demo-mode analyst; also the fallback name while the session loads. */
export const DEMO_REVIEWER = 'demo-analyst'

/**
 * The reviewer recorded with a review: the signed-in user's Cognito username (DESIGN.md §8:
 * from the identity, never typed in). Review pages are behind sign-in, so a user is present.
 */
export function useReviewer(): string {
  const { session } = useSession()
  return session.user?.username ?? DEMO_REVIEWER
}
