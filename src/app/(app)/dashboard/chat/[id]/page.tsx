import ChatView from '@/components/chat/chat-view'
export default async function ChatPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string; request?: string; files?: string }> }) {
  const { id } = await params;
  const { q, request, files } = await searchParams;
  return <ChatView key={id} conversationId={id} initialMessage={typeof q === 'string' ? q : undefined} initialRequestId={typeof request === 'string' ? request : undefined} initialAttachmentIds={typeof files === 'string' ? files.split(',').filter(Boolean).slice(0, 4) : []} />;
}
