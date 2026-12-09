import type { Meta, StoryObj } from '@storybook/react-vite'
import { DecisionBars } from './DecisionBars'

const meta = {
  title: 'Risk/DecisionBars',
  component: DecisionBars,
  args: { decisions: { APPROVE: 31, REVIEW: 12, DECLINE: 7 } },
  decorators: [
    (Story) => (
      <div className="w-[32rem] max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof DecisionBars>

export default meta
type Story = StoryObj<typeof meta>

export const Typical: Story = {}

export const NoDeclines: Story = {
  args: { decisions: { APPROVE: 40, REVIEW: 10, DECLINE: 0 } },
}

export const LargeCounts: Story = {
  args: { decisions: { APPROVE: 18_420, REVIEW: 1_312, DECLINE: 455 } },
}
