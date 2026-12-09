/**
 * The reviewer name sent with a review. DESIGN.md §8 says it comes from the signed-in user,
 * never from something the user types. Until login exists (RISK-124) every review is recorded
 * as this demo analyst; RISK-124 replaces the body with the user's identity from the ID token.
 */
export const DEMO_REVIEWER = 'demo-analyst'

export function useReviewer(): string {
  return DEMO_REVIEWER
}
