import type { Meta, StoryObj } from '@storybook/react-vite'
import { QueryClientProvider } from '@tanstack/react-query'
import type { Insight } from '@/api/types'
import { createQueryClient } from '@/lib/queryClient'
import { InsightBody } from './InsightPanel'

// The panel's content for one insight. The panel itself fetches; this story shows the states
// an analyst sees once an insight has loaded. Feedback clicks have no backend here, so they
// show the roll-back message.
const insight: Insight = {
  assessmentId: '11111111-1111-4111-8111-111111111111',
  invocationId: '22222222-2222-4222-8222-222222222222',
  generatedAt: '2026-11-27T12:00:02Z',
  model: 'stub-v1',
  promptName: 'case_summary',
  promptVersion: 'v2',
  advisory: true,
  summary:
    'This €6,925.04 payment from ES scored 55 (rules 50, ML 60). 2 rules fired, led by AMOUNT_ABOVE_THRESHOLD. The strongest ML factor is "country differs from the usual one".',
  keySignals: [
    'Amount is above the 5,000.00 threshold',
    'First payment from this customer',
    'Country differs from the usual one raises the ML score (+0.70)',
  ],
  suggestedAction: 'NEEDS_MORE_INFO',
  confidence: 'HIGH',
  caveats: ['Synthetic portfolio data'],
}

const meta = {
  title: 'Insights/InsightBody',
  component: InsightBody,
  decorators: [
    (Story) => (
      <QueryClientProvider client={createQueryClient()}>
        <div className="w-[40rem] max-w-full rounded-2xl border p-6">
          <Story />
        </div>
      </QueryClientProvider>
    ),
  ],
  args: { insight, compact: false },
} satisfies Meta<typeof InsightBody>

export default meta
type Story = StoryObj<typeof meta>

export const NeedsMoreInfo: Story = {}
export const SuggestsDecline: Story = {
  args: { insight: { ...insight, suggestedAction: 'DECLINE', confidence: 'MEDIUM' } },
}
export const Compact: Story = { args: { compact: true } }
