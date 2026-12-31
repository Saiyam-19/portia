'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { useAction, useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { Checkbox, DropdownMenu } from 'radix-ui'
import { Check, Dices, Ellipsis, KeyRound, Mail, Pencil, Plus, Trash2 } from 'lucide-react'
import { api } from '../../../../convex/_generated/api'
import type { Id } from '../../../../convex/_generated/dataModel'
import { FIELD } from '@/components/auth/field'
import { Button, CopyButton, Spinner, Tooltip } from '@/components/berthwise/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ACCESS_CODE } from '@/lib/access-code'
import { PERMISSIONS } from '@/lib/permissions'
import { cn } from '@/lib/utils'
import { errorText, FormError, Modal, selectList, selectOption, SettingsGroup, SettingsPage, SettingsRow, SettingsSection } from './parts'

type Overview = FunctionReturnType<typeof api.access.overview>
type Admin = Overview['admins'][number]
type Role = Overview['roles'][number]
type Code = Overview['codes'][number]

type Open =
  | { kind: 'add-admin' }
  | { kind: 'invited'; email: string }
  | { kind: 'resend'; admin: Admin }
  | { kind: 'password'; email: string; password: string }
  | { kind: 'reset'; admin: Admin }
  | { kind: 'role'; role?: Role }
  | { kind: 'remove-role'; role: Role }
  | { kind: 'code' }
  | { kind: 'revoke'; code: Code }

const day = (time: number) => new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export default function AccessSettings() {
  const data = useQuery(api.access.overview, {})
  const [dialog, setDialog] = useState<Open | null>(null)
  const [error, setError] = useState('')
  const setAdminRole = useMutation(api.access.setAdminRole)
  if (!data) return <div role="status" aria-label="Loading" className="grid h-full place-items-center text-ink-3"><Spinner className="size-4" /></div>

  const assignable = data.roles.filter(role => role.permissions.every(permission => data.held.includes(permission)))
  const changeRole = async (admin: Admin, value: string) => {
    setError('')
    try { await setAdminRole({ adminId: admin.id, roleId: value === 'none' ? null : value as Id<'adminRoles'> }) }
    catch (cause) { setError(errorText(cause)) }
  }
  const roleLabel = (admin: Admin) => admin.role === 'master' ? 'Master admin' : data.roles.find(role => role.id === admin.role)?.name ?? 'No access'
  const addAdmin = <Button size="sm" leading={<Plus />} disabled={!assignable.length} onClick={() => setDialog({ kind: 'add-admin' })}>Add admin</Button>

  return <SettingsPage>
    <SettingsSection title="Admins" action={assignable.length ? addAdmin : <Tooltip label="Create a role first" side="bottom" align="end">{addAdmin}</Tooltip>}>
      {error && <div className="mb-2.5"><FormError>{error}</FormError></div>}
      <SettingsGroup>{data.admins.map(admin => <SettingsRow key={admin.id} title={<>{admin.name || admin.email}{admin.id === data.me && <span className="font-normal text-ink-3"> (you)</span>}</>} description={admin.invited ? 'Invited, no account yet' : admin.email}>
        {admin.manageable ? <>
          <Select value={admin.role ?? 'none'} onValueChange={value => void changeRole(admin, value)}>
            <SelectTrigger size="sm" aria-label={`Role for ${admin.email}`} className="min-w-32 text-[12.5px]"><SelectValue /></SelectTrigger>
            <SelectContent position="popper" align="end" className={selectList}>
              {assignable.map(role => <SelectItem className={selectOption} key={role.id} value={role.id}>{role.name}</SelectItem>)}
              <SelectItem className={selectOption} value="none">No access</SelectItem>
            </SelectContent>
          </Select>
          <RowMenu label={`Actions for ${admin.email}`} items={[admin.invited
            ? { label: 'Send the link again', icon: <Mail />, onSelect: () => setDialog({ kind: 'resend', admin }) }
            : { label: 'Reset password', icon: <KeyRound />, onSelect: () => setDialog({ kind: 'reset', admin }) }]} />
        </> : <span className="text-[12.5px] text-ink-3">{roleLabel(admin)}</span>}
      </SettingsRow>)}</SettingsGroup>
    </SettingsSection>

    <SettingsSection title="Roles" action={<Button size="sm" leading={<Plus />} onClick={() => setDialog({ kind: 'role' })}>New role</Button>}>
      <SettingsGroup>
        <SettingsRow title="Master admin" />
        {data.roles.map(role => <SettingsRow key={role.id} title={role.name}
          description={`${PERMISSIONS.filter(permission => role.permissions.includes(permission.id)).map(permission => permission.label).join(', ')} · ${role.admins === 1 ? '1 admin' : `${role.admins} admins`}`}>
          {role.editable && <RowMenu label={`Actions for ${role.name}`} items={[
            { label: 'Edit', icon: <Pencil />, onSelect: () => setDialog({ kind: 'role', role }) },
            { label: 'Delete', icon: <Trash2 />, onSelect: () => setDialog({ kind: 'remove-role', role }), destructive: true },
          ]} />}
        </SettingsRow>)}
      </SettingsGroup>
    </SettingsSection>

    <SettingsSection title="Access codes" action={<Button size="sm" leading={<Plus />} onClick={() => setDialog({ kind: 'code' })}>New code</Button>}>
      <SettingsGroup>{data.codes.map(code => <SettingsRow key={code.id} title={code.label} description={`Created ${day(code.createdAt)} · ${code.lastUsedAt ? `Last used ${day(code.lastUsedAt)}` : 'Not used yet'}`}>
        <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: 'revoke', code })}>Revoke</Button>
      </SettingsRow>)}</SettingsGroup>
    </SettingsSection>

    <Dialogs dialog={dialog} setDialog={setDialog} data={data} assignable={assignable} />
  </SettingsPage>
}

function RowMenu({ label, items }: { label: string; items: { label: string; icon: ReactNode; onSelect: () => void; destructive?: boolean }[] }) {
  return <DropdownMenu.Root>
    <DropdownMenu.Trigger asChild><Button variant="ghost" size="icon-sm" aria-label={label}><Ellipsis /></Button></DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content align="end" sideOffset={4} className="app-root z-50 min-w-40 rounded-[11px] bg-surface p-1 text-ink shadow-overlay">
        {items.map(item => <DropdownMenu.Item key={item.label} onSelect={item.onSelect}
          className={cn('flex cursor-default items-center gap-2 rounded-[7px] px-2 py-1.5 text-[12.5px] outline-none data-[highlighted]:bg-hover [&_svg]:size-3.5 [&_svg]:text-ink-3', item.destructive && 'text-red [&_svg]:text-red')}>
          {item.icon}{item.label}
        </DropdownMenu.Item>)}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
}

/** Keeps the last dialog's content in place while it animates out. */
function Dialogs({ dialog, setDialog, data, assignable }: { dialog: Open | null; setDialog: (dialog: Open | null) => void; data: Overview; assignable: Role[] }) {
  const [last, setLast] = useState(dialog)
  if (dialog && dialog !== last) setLast(dialog)
  const removeRole = useMutation(api.access.removeRole)
  const revokeCode = useMutation(api.access.revokeCode)
  const resetPassword = useAction(api.access.resetPassword)
  const resendInvite = useMutation(api.access.resendInvite)
  const shown = dialog ?? last
  if (!shown) return null
  const close = () => setDialog(null)
  const modal = { open: dialog !== null, onOpenChange: (open: boolean) => { if (!open) close() } }

  switch (shown.kind) {
    case 'add-admin': return <Modal {...modal} title="Add admin" description="We’ll email them a link to confirm the address and create their account. It only works on the admin site.">
      <AdminForm roles={assignable} onCancel={close} onDone={email => setDialog({ kind: 'invited', email })} />
    </Modal>
    case 'invited': return <Modal {...modal} title="Link sent" description={`${shown.email} has 24 hours to open it and choose a name and password. They’ll also need an access code to sign in, so send them one.`}>
      <div className="mt-5 flex justify-end"><Button variant="primary" size="sm" onClick={close}>Done</Button></div>
    </Modal>
    case 'resend': return <Modal {...modal} title="Send the link again?" description={`${shown.admin.email} gets a new link, which works for 24 hours.`}>
      <Confirm label="Send link" onCancel={close} run={async () => { await resendInvite({ adminId: shown.admin.id }); close() }} />
    </Modal>
    case 'password': return <Modal {...modal} title="Pass on this password" description={`Send it to ${shown.email}. It can’t be shown again, though you can reset it later.`}>
      <div className="mt-4 flex items-center gap-1 rounded-control bg-field py-1 ps-3 pe-1 shadow-hairline"><code className="min-w-0 flex-1 font-mono text-[13px] break-all select-all">{shown.password}</code><CopyButton text={shown.password} label="Copy password" /></div>
      <div className="mt-5 flex justify-end"><Button variant="primary" size="sm" onClick={close}>Done</Button></div>
    </Modal>
    case 'reset': return <Modal {...modal} title="Reset password?" description={`${shown.admin.email} is signed out everywhere and needs the new password to sign in again.`}>
      <Confirm label="Reset password" onCancel={close} run={async () => {
        const { password } = await resetPassword({ adminId: shown.admin.id })
        setDialog({ kind: 'password', email: shown.admin.email, password })
      }} />
    </Modal>
    case 'role': return <Modal {...modal} title={shown.role ? 'Edit role' : 'New role'}><RoleForm key={shown.role?.id} role={shown.role} held={data.held} onDone={close} /></Modal>
    case 'remove-role': return <Modal {...modal} title={`Delete “${shown.role.name}”?`} description={shown.role.admins ? 'Admins still have this role. Give them another one first.' : 'No admin has this role.'}>
      <Confirm label="Delete" destructive disabled={shown.role.admins > 0} onCancel={close} run={async () => { await removeRole({ roleId: shown.role.id }); close() }} />
    </Modal>
    case 'code': return <Modal {...modal} title="New access code" description="Copy the code before you save. It can’t be shown again."><CodeForm onDone={close} /></Modal>
    case 'revoke': return <Modal {...modal} title={`Revoke “${shown.code.label}”?`} description="It stops opening the sign-in form straight away. Admins who are already signed in stay signed in.">
      <Confirm label="Revoke" destructive onCancel={close} run={async () => { await revokeCode({ codeId: shown.code.id }); close() }} />
    </Modal>
  }
}

function useSubmit(run: () => Promise<void>) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return { busy, error, submit: async (event?: FormEvent) => {
    event?.preventDefault()
    setBusy(true); setError('')
    try { await run() } catch (cause) { setError(errorText(cause)) } finally { setBusy(false) }
  } }
}

function Confirm({ label, destructive, disabled, onCancel, run }: { label: string; destructive?: boolean; disabled?: boolean; onCancel: () => void; run: () => Promise<void> }) {
  const { busy, error, submit } = useSubmit(run)
  return <div className="mt-4 space-y-4">
    <FormError>{error}</FormError>
    <div className="flex justify-end gap-2"><Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button><Button variant={destructive ? 'destructive' : 'primary'} size="sm" loading={busy} disabled={disabled} onClick={() => void submit()}>{label}</Button></div>
  </div>
}

const LABEL = 'mb-1.5 block text-xs font-medium text-ink-2'

function AdminForm({ roles, onCancel, onDone }: { roles: Role[]; onCancel: () => void; onDone: (email: string) => void }) {
  const inviteAdmin = useMutation(api.access.inviteAdmin)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState(roles[0]?.id)
  const { busy, error, submit } = useSubmit(async () => {
    await inviteAdmin({ email, roleId: role })
    onDone(email.trim())
  })
  return <form onSubmit={submit} className="mt-4 space-y-4">
    <div><label htmlFor="admin-email" className={LABEL}>Email</label><input id="admin-email" type="email" value={email} onChange={event => setEmail(event.target.value)} required autoComplete="off" className={FIELD} /></div>
    <div><label htmlFor="admin-role" className={LABEL}>Role</label>
      <Select value={role} onValueChange={value => setRole(value as Id<'adminRoles'>)}>
        <SelectTrigger id="admin-role" className="h-9! w-full text-[13px]"><SelectValue /></SelectTrigger>
        <SelectContent position="popper" className={selectList}>{roles.map(item => <SelectItem className={selectOption} key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent>
      </Select>
    </div>
    <FormError>{error}</FormError>
    <div className="flex justify-end gap-2"><Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button><Button type="submit" variant="primary" size="sm" loading={busy}>Send link</Button></div>
  </form>
}

function RoleForm({ role, held, onDone }: { role?: Role; held: Overview['held']; onDone: () => void }) {
  const saveRole = useMutation(api.access.saveRole)
  const [name, setName] = useState(role?.name ?? '')
  const [permissions, setPermissions] = useState(role?.permissions ?? [])
  const { busy, error, submit } = useSubmit(async () => { await saveRole({ roleId: role?.id, name, permissions }); onDone() })
  return <form onSubmit={submit} className="mt-4 space-y-4">
    <div><label htmlFor="role-name" className={LABEL}>Name</label><input id="role-name" value={name} onChange={event => setName(event.target.value)} required maxLength={60} autoComplete="off" placeholder="Content editor" className={FIELD} /></div>
    <fieldset><legend className={LABEL}>Permissions</legend>
      <div className="divide-y divide-line rounded-xl shadow-hairline">{PERMISSIONS.map(({ id, label, description }) => {
        const allowed = held.includes(id)
        return <label key={id} className={cn('flex items-start gap-3 px-3 py-2.5', !allowed && 'opacity-50')}>
          <Checkbox.Root disabled={!allowed} checked={permissions.includes(id)} onCheckedChange={checked => setPermissions(now => checked === true ? [...now, id] : now.filter(item => item !== id))}
            className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[5px] bg-field outline-none shadow-[inset_0_0_0_1px_var(--line-strong)] focus-visible:ring-2 focus-visible:ring-accent data-[state=checked]:bg-ink data-[state=checked]:text-canvas">
            <Checkbox.Indicator><Check className="size-3" strokeWidth={3} /></Checkbox.Indicator>
          </Checkbox.Root>
          <span><span className="block text-[13px] text-ink">{label}</span><span className="block text-[12px] leading-[18px] text-ink-3">{allowed ? description : 'You don’t have this permission, so you can’t give it.'}</span></span>
        </label>
      })}</div>
    </fieldset>
    <FormError>{error}</FormError>
    <div className="flex justify-end gap-2"><Button variant="ghost" size="sm" onClick={onDone}>Cancel</Button><Button type="submit" variant="primary" size="sm" loading={busy} disabled={!permissions.length}>{role ? 'Save' : 'Create role'}</Button></div>
  </form>
}

/** Four groups of four, easy to read out: 32 symbols without look-alikes, 80 bits. */
function generateCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => alphabet[byte % 32]).join('').match(/.{4}/g)!.join('-')
}

function CodeForm({ onDone }: { onDone: () => void }) {
  const createCode = useMutation(api.access.createCode)
  const [label, setLabel] = useState('')
  const [code, setCode] = useState(generateCode)
  const { busy, error, submit } = useSubmit(async () => { await createCode({ label, code }); onDone() })
  return <form onSubmit={submit} className="mt-4 space-y-4">
    <div><label htmlFor="code-label" className={LABEL}>Label</label><input id="code-label" value={label} onChange={event => setLabel(event.target.value)} required maxLength={60} autoComplete="off" placeholder="Who it’s for" className={FIELD} /></div>
    <div><label htmlFor="code-value" className={LABEL}>Code</label>
      <div className="flex items-center gap-1.5">
        <input id="code-value" value={code} onChange={event => setCode(event.target.value)} required minLength={ACCESS_CODE.min} maxLength={ACCESS_CODE.max} autoComplete="off" spellCheck={false} aria-describedby="code-hint" className={cn(FIELD, 'font-mono')} />
        <CopyButton text={code} label="Copy code" />
        <Button variant="ghost" size="icon-sm" aria-label="Generate another code" title="Generate another code" onClick={() => setCode(generateCode())}><Dices /></Button>
      </div>
      <p id="code-hint" className="mt-1.5 text-xs text-ink-3">Or type your own, {ACCESS_CODE.min} to {ACCESS_CODE.max} characters.</p>
    </div>
    <FormError>{error}</FormError>
    <div className="flex justify-end gap-2"><Button variant="ghost" size="sm" onClick={onDone}>Cancel</Button><Button type="submit" variant="primary" size="sm" loading={busy}>Create code</Button></div>
  </form>
}
