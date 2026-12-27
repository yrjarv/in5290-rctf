import { z } from 'zod/mini'
import { response } from '../internal'
import { example } from '../util/example'

export const GoodGitOpsWebhook = response('goodGitOpsWebhook', {
  status: 200,
  message: 'GitOps challenge sync completed.',
  data: z.object({
    created: example(z.int(), 1).check(z.describe('Challenges created.')),
    replaced: example(z.int(), 2).check(z.describe('Challenges replaced.')),
    deleted: example(z.int(), 1).check(z.describe('Challenges deleted.')),
  }),
})
