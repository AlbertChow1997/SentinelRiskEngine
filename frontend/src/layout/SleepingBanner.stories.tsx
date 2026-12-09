import type { Meta, StoryObj } from '@storybook/react-vite'
import { SleepingNotice } from './SleepingBanner'

const meta = {
  title: 'Layout/SleepingNotice',
  component: SleepingNotice,
  parameters: { layout: 'fullscreen' },
  args: { local: false },
} satisfies Meta<typeof SleepingNotice>

export default meta
type Story = StoryObj<typeof meta>

export const Staging: Story = {}

export const LocalDevelopment: Story = {
  args: { local: true },
}
