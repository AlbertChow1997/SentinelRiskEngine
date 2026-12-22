import type { Meta, StoryObj } from '@storybook/react-vite'
import { Gauge } from 'lucide-react'
import { StatTile } from './StatTile'

const meta = {
  title: 'Charts/StatTile',
  component: StatTile,
  args: { label: 'Decline rate', value: '14%', detail: '7 of 50 payments' },
  // A tile is one term and its description, so it always sits inside a <dl>.
  decorators: [
    (Story) => (
      <dl className="w-60">
        <Story />
      </dl>
    ),
  ],
} satisfies Meta<typeof StatTile>

export default meta
type Story = StoryObj<typeof meta>

export const WithDetail: Story = {}

export const ValueOnly: Story = {
  args: { label: 'Assessments', value: '1,284', detail: undefined },
}

export const NoData: Story = {
  args: { label: 'Average risk score', value: '—', detail: 'No assessments in this period' },
}

export const WithIconAndMeter: Story = {
  args: {
    icon: Gauge,
    label: 'Average risk score',
    value: '33.9',
    detail: 'Low band',
    visual: (
      <div className="h-1.5 overflow-hidden rounded-full bg-risk-low-surface">
        <div className="h-full w-1/3 rounded-full bg-risk-low-mark" />
      </div>
    ),
  },
}
