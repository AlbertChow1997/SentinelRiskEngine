export interface NavItem {
  to: string
  label: string
}

// Top navigation from DESIGN.md §8.8.2.
export const primaryNav: readonly NavItem[] = [
  { to: '/product', label: 'Product' },
  { to: '/sample', label: 'Sample' },
  { to: '/about', label: 'About us' },
  { to: '/pricing', label: 'Pricing' },
]

const dashboard: NavItem = { to: '/dashboard', label: 'Dashboard' }

/** "Dashboard" appears after "Sample" only when signed in. */
export function navFor(signedIn: boolean): readonly NavItem[] {
  if (!signedIn) return primaryNav
  return [...primaryNav.slice(0, 2), dashboard, ...primaryNav.slice(2)]
}
