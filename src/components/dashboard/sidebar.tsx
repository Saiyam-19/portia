'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { optimisticallyUpdateValueInPaginatedQuery, useMutation, usePaginatedQuery } from 'convex/react'
import { AlertDialog } from 'radix-ui'
import { api } from '../../../convex/_generated/api'
import type { Id } from '../../../convex/_generated/dataModel'
import { Sidebar as VisualSidebar, type Conversation } from '@/components/berthwise/sidebar'
import { AccountMenu } from '@/components/berthwise/account-menu'
import { useSidebar } from '@/components/ui/sidebar'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/berthwise/ui/button'
import type { Permission } from '@/lib/permissions'
import { allowedSections, openSettings } from './settings/navigation'

export default function Sidebar({ email, name, permissions }: { email: string; name: string; /** Null outside the admin site. */ permissions: readonly Permission[] | null }) {
  const history = usePaginatedQuery(api.conversations.list, {}, { initialNumItems: 30 })
  const search = useRef<HTMLInputElement>(null)
  const pathname = usePathname()
  const router = useRouter()
  const { open, openMobile, toggleSidebar, setOpen, setOpenMobile, isMobile } = useSidebar()
  const activeId = pathname.startsWith('/dashboard/chat/') ? pathname.split('/').at(-1) ?? null : null
  const settings = allowedSections(permissions ?? [])[0]
  const navigate = (path: string) => { router.push(path); setOpenMobile(false) }
  const rename = useMutation(api.conversations.update).withOptimisticUpdate((store, { conversationId, title }) => {
    if (title !== undefined) optimisticallyUpdateValueInPaginatedQuery(store, api.conversations.list, {}, chat => chat.id === conversationId ? { ...chat, title: title.trim() } : chat)
  })
  const removeConversation = useMutation(api.conversations.remove)
  const [pendingDelete, setPendingDelete] = useState<Conversation | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const remove = async (chat: Conversation) => {
    setDeleting(true); setDeleteError('')
    try {
      if (history.results.some(item => item.id === chat.id && item.state === 'running')) {
        const response = await fetch('/api/chat/cancel', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ conversationId: chat.id }) })
        if (!response.ok) throw new Error('Stop failed')
      }
      if (chat.id === activeId) router.replace('/dashboard')
      await removeConversation({ conversationId: chat.id as Id<'conversations'> })
      setPendingDelete(null)
    } catch { setDeleteError('Couldn’t delete this chat. Please try again.') }
    finally { setDeleting(false) }
  }
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey
      if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault(); if (isMobile) setOpenMobile(true); else setOpen(true)
        setTimeout(() => search.current?.focus(), 100)
      } else if (mod && event.shiftKey && event.key.toLowerCase() === 'o') {
        event.preventDefault(); router.push('/dashboard'); setOpenMobile(false)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [router, setOpen, setOpenMobile, isMobile])
  const content = (
    <VisualSidebar conversations={history.results} activeId={activeId} running={new Set(history.results.filter(chat => chat.state === 'running').map(chat => chat.id))}
      onSelect={id => navigate(`/dashboard/chat/${id}`)}
      onRename={(id, title) => void rename({ conversationId: id as Id<'conversations'>, title }).catch(() => undefined)}
      onDelete={chat => { setDeleteError(''); setPendingDelete(chat) }}
      onNew={() => navigate('/dashboard')} onCollapse={() => isMobile ? setOpenMobile(false) : toggleSidebar()}
      searchRef={search}
      loading={history.status === 'LoadingFirstPage'} account={<AccountMenu name={name} email={email} onFiles={() => navigate('/dashboard/artifacts')} isAdmin={permissions !== null} onSettings={settings ? () => { setOpenMobile(false); openSettings(settings.id) } : undefined} />}
      footer={<>
        {history.status === 'CanLoadMore' && <Button variant="ghost" size="sm" onClick={() => history.loadMore(30)}>Load more chats</Button>}
        {history.status === 'LoadingMore' && <p role="status" className="px-2 py-3 text-xs text-ink-3">Loading more…</p>}
      </>} />
  )
  const confirmDelete = <AlertDialog.Root open={pendingDelete !== null} onOpenChange={open => { if (!open && !deleting) setPendingDelete(null) }}>
    <AlertDialog.Portal>
      <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/30" style={{ animation: 'fade-in 150ms both' }} />
      <AlertDialog.Content className="app-root fixed top-1/2 left-1/2 z-50 w-[calc(100vw-32px)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-[14px] bg-surface p-5 text-ink shadow-overlay" style={{ animation: 'fade-in 150ms both' }}>
        <AlertDialog.Title className="text-[14px] font-medium">Delete chat?</AlertDialog.Title>
        <AlertDialog.Description className="mt-1.5 text-[12.5px] leading-relaxed text-ink-2">
          “{pendingDelete?.title}” and its messages will be deleted. Saved memories are kept.
        </AlertDialog.Description>
        {deleteError && <p role="alert" className="mt-3 text-[12px] text-red">{deleteError}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <AlertDialog.Cancel asChild><Button variant="ghost" size="sm" disabled={deleting}>Cancel</Button></AlertDialog.Cancel>
          <Button variant="destructive" size="sm" loading={deleting} onClick={() => pendingDelete && void remove(pendingDelete)}>Delete</Button>
        </div>
      </AlertDialog.Content>
    </AlertDialog.Portal>
  </AlertDialog.Root>
  if (isMobile) return <><Sheet open={openMobile} onOpenChange={setOpenMobile}>
    <SheetContent side="left" showCloseButton={false} className="app-root max-w-[calc(100vw-32px)] bg-sidebar p-0 text-ink data-[side=left]:w-[268px] data-[side=left]:border-0">
      <SheetHeader className="sr-only"><SheetTitle>Chats</SheetTitle><SheetDescription>Search your chats or start a new conversation.</SheetDescription></SheetHeader>
      {content}
    </SheetContent>
  </Sheet>{confirmDelete}</>
  return <><aside aria-label="Chat navigation" data-state={open ? 'expanded' : 'collapsed'} className="peer relative hidden shrink-0 overflow-clip lg:block" style={{ width: open ? 268 : 0, transition: 'width 320ms cubic-bezier(0.23,1,0.32,1)' }}>
    <div className="h-full w-[268px] transition-[opacity,transform] duration-300" style={{ opacity: open ? 1 : 0, transform: open ? 'none' : 'translateX(-12px)', transitionTimingFunction: 'cubic-bezier(0.23,1,0.32,1)' }} inert={!open}>{content}</div>
  </aside>{confirmDelete}</>
}
