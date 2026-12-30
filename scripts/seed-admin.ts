// bun run seed:admin
import { ConvexHttpClient } from 'convex/browser'
import { z } from 'zod'
import { api } from '../convex/_generated/api'
import { serverConfig } from '../src/lib/config'

const { convexUrl, serverSecret: secret } = serverConfig()
const { ACCESS_CODE } = z.object({ ACCESS_CODE: z.string().min(1) }).parse(process.env)

console.log('Seeding', new URL(convexUrl).host)
const created = await new ConvexHttpClient(convexUrl).mutation(api.admin.seed, { secret, accessCode: ACCESS_CODE })
console.log(created ? 'Set the access code.' : 'An access code is already set; left as is.')
