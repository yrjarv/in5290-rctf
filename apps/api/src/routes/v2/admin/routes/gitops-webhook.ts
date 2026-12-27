import { GitOpsWebhookRouteV2 } from '@rctf/types'
import { syncChallengesFromGit } from '../../../../services/gitops'
import adminGroup from '../group'

adminGroup.route(GitOpsWebhookRouteV2, async ({ res, ctx }) => {
  const result = await syncChallengesFromGit(
    ctx.var.db,
    ctx.var.redis,
    ctx.var.logger
  )
  return res.goodGitOpsWebhook(result)
})
