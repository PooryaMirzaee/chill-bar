import type { FastifyInstance } from 'fastify'
import { fetchRandomHafezFaal } from '../lib/ganjoor.js'

export async function yaldaFalRoutes(app: FastifyInstance) {
  app.get(
    '/api/yalda-fal',
    {
      config: {
        rateLimit: {
          max: 60,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
      try {
        return await fetchRandomHafezFaal()
      } catch (err) {
        request.log.error({ err }, 'yalda-fal ganjoor fetch failed')
        return reply.code(502).send({ error: 'دریافت فال از گنجور ممکن نشد' })
      }
    },
  )
}
