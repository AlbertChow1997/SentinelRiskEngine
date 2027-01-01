import { LogOut, Settings, Sparkles } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { Link } from 'react-router'
import { DEVELOPER_ROLES, hasAnyRole, primaryRole, roleLabel } from '@/auth/roles'
import type { SessionUser } from '@/auth/session'
import { cn } from '@/lib/utils'

const itemClass =
  'flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none select-none data-[highlighted]:bg-muted'

/** The signed-in user's avatar and menu: role, settings, the LLM Console if allowed, log out. */
export function AccountMenu({
  user,
  onSignOut,
  onDark,
}: {
  user: SessionUser
  onSignOut: () => void
  onDark: boolean
}) {
  const role = roleLabel[primaryRole(user.roles)]
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={`Account menu for ${user.username}, ${role}`}
        className={cn(
          'grid size-9 place-items-center rounded-full text-sm font-semibold uppercase outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
          onDark ? 'bg-hero-foreground text-hero' : 'bg-brand text-brand-foreground',
        )}
      >
        <span aria-hidden="true">{user.username.replace(/^demo-/, '').slice(0, 2)}</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 min-w-56 rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg"
        >
          <div className="px-3 py-2">
            <p className="text-sm font-medium">{user.username}</p>
            <p className="text-xs text-muted-foreground">{role}</p>
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item asChild className={itemClass}>
            <Link to="/settings">
              <Settings aria-hidden="true" className="size-4" />
              Settings
            </Link>
          </DropdownMenu.Item>
          {hasAnyRole(user.roles, DEVELOPER_ROLES) && (
            <DropdownMenu.Item asChild className={itemClass}>
              <Link to="/internal/llm">
                <Sparkles aria-hidden="true" className="size-4" />
                LLM Console
              </Link>
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item className={itemClass} onSelect={onSignOut}>
            <LogOut aria-hidden="true" className="size-4" />
            Log out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
