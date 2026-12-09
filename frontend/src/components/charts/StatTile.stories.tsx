import type { Meta, StoryObj } from '@storybook/react-vite'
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
