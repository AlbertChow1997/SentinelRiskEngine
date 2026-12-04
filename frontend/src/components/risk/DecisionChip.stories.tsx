import type { Meta, StoryObj } from '@storybook/react-vite'
import { DecisionChip } from './DecisionChip'

const meta = {
  title: 'Risk/DecisionChip',
  component: DecisionChip,
  args: { decision: 'REVIEW' },
  argTypes: { decision: { control: 'inline-radio', options: ['APPROVE', 'REVIEW', 'DECLINE'] } },
} satisfies Meta<typeof DecisionChip>

export default meta
type Story = StoryObj<typeof meta>

export const Interactive: Story = {}

export const AllDecisions: Story = {
  render: () => (
    <div className="flex gap-2">
      <DecisionChip decision="APPROVE" />
      <DecisionChip decision="REVIEW" />
      <DecisionChip decision="DECLINE" />
    </div>
  ),
}
