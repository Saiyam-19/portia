// bun run seed:admin
import { ConvexHttpClient } from 'convex/browser'
import { z } from 'zod'
import { api } from '../convex/_generated/api'
import { serverConfig } from '../src/lib/config'

const { convexUrl, serverSecret: secret } = serverConfig()
const env = z.object({
  MASTER_ADMIN_EMAIL: z.email(),
  MASTER_ADMIN_PASSWORD: z.string().min(8).max(128),
  ACCESS_CODE: z.string().min(1),
}).parse(process.env)

console.log('Seeding', new URL(convexUrl).host)
const result = await new ConvexHttpClient(convexUrl).action(api.admin.seed, {
  secret, email: env.MASTER_ADMIN_EMAIL, password: env.MASTER_ADMIN_PASSWORD, accessCode: env.ACCESS_CODE,
})
console.log(result.createdMaster ? 'Created the master admin.' : 'The master admin already exists; left as is.')
console.log(result.createdCode ? 'Set the access code.' : 'An access code is already set; left as is.')
