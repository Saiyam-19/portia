/** What a role can allow on the admin site. The master admin always holds all of them. */
export const PERMISSIONS = [
  { id: 'site:edit', label: 'Edit site assets', description: 'Change the landing page’s copy and images as a draft' },
  { id: 'site:publish', label: 'Publish site assets', description: 'Make a draft live on the landing page' },
  { id: 'sources:view', label: 'View source files', description: 'Read the port documents the agent works from' },
  { id: 'access:manage', label: 'Manage access', description: 'Add admins, edit roles and manage access codes' },
] as const

export type Permission = (typeof PERMISSIONS)[number]['id']
