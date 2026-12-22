import type { Meta, StoryObj } from '@storybook/react-vite'
import { ScoreHistogram, type ScoreBucket } from './ScoreHistogram'

function buckets(counts: number[]): ScoreBucket[] {
  return counts.map((count, index) => ({ bucketStart: index * 10, count }))
}

const meta = {
  title: 'Risk/ScoreHistogram',
  component: ScoreHistogram,
  args: { buckets: buckets([9, 11, 7, 5, 4, 3, 2, 3, 4, 2]) },
  decorators: [
    (Story) => (
      <div className="w-[32rem] max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ScoreHistogram>

export default meta
type Story = StoryObj<typeof meta>

export const Typical: Story = {}

export const MostlyHighRisk: Story = {
  args: { buckets: buckets([0, 1, 0, 2, 3, 4, 6, 12, 19, 25]) },
}

export const LargeCounts: Story = {
  args: { buckets: buckets([4_210, 5_630, 3_120, 2_015, 1_480, 990, 620, 410, 280, 145]) },
}
