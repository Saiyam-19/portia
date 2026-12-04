'use client'

import { Children, isValidElement, memo, useRef, useState, type ReactElement, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Check, Code2, Copy, Globe, WrapText } from 'lucide-react'
import { Tooltip } from '@/components/berthwise/ui/button'
import { cn } from '@/lib/utils'

/* ── copy feedback shared by code blocks and tables ────────────────────── */

function useCopy() {
  const [copied, setCopied] = useState(false)
  const timer = useRef(0)
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => {
    setCopied(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), 1200)
  }, () => undefined)
  return [copied, copy] as const
}

const chromeButton = 'flex h-6 items-center gap-1 rounded-[6px] px-1.5 text-[12px] font-medium text-ink-3 transition-colors duration-100 hover:bg-hover hover:text-ink [&_svg]:size-3'

/* ── code: Beautiful UI's code block, with T3 Code's wrap toggle ───────── */

const KEYWORDS = new Set(['import', 'from', 'export', 'default', 'async', 'function', 'const', 'let', 'var', 'await', 'return', 'if', 'else', 'for', 'while', 'new', 'throw', 'try', 'catch', 'null', 'true', 'false', 'undefined', 'def', 'class', 'in', 'of', 'None', 'True', 'False', 'SELECT', 'FROM', 'WHERE'])
const TOKEN = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`]*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b(?=\s*\()|\b[A-Za-z_]+\b)/g

/** Light coloring from Beautiful UI: strings and numbers, keywords, calls. */
function highlight(code: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let last = 0
  for (const match of code.matchAll(TOKEN)) {
    const token = match[0]
    const index = match.index ?? 0
    const isCall = /^[A-Za-z_$]/.test(token) && code.slice(index + token.length).trimStart().startsWith('(')
    const color = /^["'`\d]/.test(token) ? 'var(--orange)' : KEYWORDS.has(token) ? 'var(--accent-ink)' : isCall ? 'var(--ink)' : null
    if (!color) continue
    if (index > last) nodes.push(code.slice(last, index))
    nodes.push(<span key={index} style={{ color, fontWeight: isCall && !KEYWORDS.has(token) ? 500 : undefined }}>{token}</span>)
    last = index + token.length
  }
  if (last < code.length) nodes.push(code.slice(last))
  return nodes
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [wrap, setWrap] = useState(false)
  const [copied, copy] = useCopy()
  const plain = !language || /^(text|txt|plain|plaintext)$/i.test(language)
  return (
    <div className="md-codeblock overflow-hidden rounded-card bg-surface shadow-card" data-wrap={wrap || undefined}>
      <div className="flex h-8 items-center gap-2 border-b border-line pr-1 pl-3 select-none">
        <span className="inline-flex min-w-0 items-center gap-[7px] text-ink-3">
          <Code2 className="size-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <span className="truncate font-mono text-[11.5px] leading-none text-ink-2">{language || 'text'}</span>
        </span>
        <span role="toolbar" aria-label="Code block actions" className="ml-auto flex items-center gap-0.5">
          <Tooltip label={wrap ? 'Disable line wrap' : 'Wrap lines'}>
            <button type="button" aria-pressed={wrap} aria-label={wrap ? 'Disable line wrap' : 'Wrap lines'} onClick={() => setWrap(value => !value)} className={cn(chromeButton, 'w-6 justify-center px-0', wrap && 'bg-hover-2 text-ink')}><WrapText aria-hidden="true" /></button>
          </Tooltip>
          <button type="button" aria-label={copied ? 'Copied' : 'Copy code'} onClick={() => void copy(code.replace(/\n$/, ''))} className={cn(chromeButton, copied && 'text-green hover:text-green')}>
            {copied ? <Check strokeWidth={3} aria-hidden="true" /> : <Copy aria-hidden="true" />}{copied ? 'Copied' : 'Copy'}
          </button>
        </span>
      </div>
      <pre className="overflow-x-auto px-3 py-2.5 font-mono text-[12.5px] leading-[1.65] text-ink-2"><code>{plain ? code : highlight(code)}</code></pre>
    </div>
  )
}

/* ── tables: T3 Code's row separators, copyable for a spreadsheet ──────── */

function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children)
  return ''
}

function Table({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLTableElement>(null)
  const [copied, copy] = useCopy()
  // Tab-separated rows paste into Excel or Sheets as cells and still read as plain text.
  const asTsv = () => [...(ref.current?.rows ?? [])].map(row => [...row.cells].map(cell => cell.innerText.replace(/\s+/g, ' ').trim()).join('\t')).join('\n')
  return (
    <div className="md-table">
      <div className="scroll-quiet overflow-x-auto"><table ref={ref}>{children}</table></div>
      <div className="-mx-1 mt-0.5 flex justify-end select-none">
        <Tooltip label={copied ? 'Copied' : 'Copy table'}>
          <button type="button" aria-label={copied ? 'Copied' : 'Copy table'} onClick={() => void copy(asTsv())} className={cn(chromeButton, 'w-6 justify-center px-0', copied && 'text-green hover:text-green')}>
            {copied ? <Check strokeWidth={3} aria-hidden="true" /> : <Copy aria-hidden="true" />}
          </button>
        </Tooltip>
      </div>
    </div>
  )
}

/* ── elements ──────────────────────────────────────────────────────────── */

const SAFE_URL = /^(https?:|mailto:|#)/i

const components: Components = {
  // Model output can echo text from uploaded documents. An image would load its URL
  // without a click, so a prompt injection could leak data through the query string;
  // show images as ordinary links instead. Links get a globe rather than the site's
  // favicon for the same reason: fetching it would reach the host unasked.
  img: ({ src, alt }) => typeof src === 'string' && /^https?:\/\//i.test(src)
    ? <a href={src} target="_blank" rel="noreferrer noopener">{alt?.trim() || 'Image link'}</a>
    : <span>{alt}</span>,
  a: ({ children, href }) => {
    if (!href || !SAFE_URL.test(href)) return <span>{children}</span>
    if (href.startsWith('#')) return <a href={href}>{children}</a>
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        <Globe className="md-link-icon" aria-hidden="true" />{children}
      </a>
    )
  },
  pre: ({ children }) => {
    const code = Children.toArray(children).find(isValidElement) as ReactElement<{ className?: string; children?: ReactNode }> | undefined
    const language = code?.props.className?.match(/language-([\w+#.-]+)/)?.[1] ?? ''
    return <CodeBlock code={textOf(code?.props.children)} language={language} />
  },
  table: ({ children }) => <Table>{children}</Table>,
}

/* ── streaming: split at block boundaries so finished blocks stay put ──── */

const FENCE = /^ {0,3}(`{3,}|~{3,})/
/** Lines that continue the block above them: indented text or another list item. */
const CONTINUES = /^(\s+\S|\s*([-*+]|\d+[.)])\s)/
/** Syntax that reaches across blocks; such documents render whole. */
const SPANS_BLOCKS = /^ {0,3}\[[^\]]+\]:\s|\[\^[^\]]+\]/m

export function splitBlocks(text: string): string[] {
  if (SPANS_BLOCKS.test(text)) return [text]
  const blocks: string[] = []
  let current: string[] = []
  let fence: string | null = null
  let blank = false
  for (const line of text.split('\n')) {
    const marker = line.match(FENCE)?.[1]
    if (marker && (!fence || marker[0] === fence[0] && marker.length >= fence.length)) fence = fence ? null : marker
    if (!fence && blank && line.trim() && !CONTINUES.test(line) && current.some(entry => entry.trim())) {
      blocks.push(current.join('\n'))
      current = []
    }
    current.push(line)
    blank = !fence && !line.trim()
  }
  if (current.length) blocks.push(current.join('\n'))
  return blocks
}

const Block = memo(function Block({ text }: { text: string }) {
  return <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{text}</ReactMarkdown>
})

/**
 * Chat markdown: T3 Code's typography over Beautiful UI's surfaces. While streaming,
 * the text renders block by block, so only the tail re-parses and each new block
 * resolves in once; a caret rides the end.
 */
export const Markdown = memo(function Markdown({ content, streaming, size = 'md' }: { content: string; streaming?: boolean; size?: 'md' | 'sm' }) {
  return (
    <div className={cn('chat-markdown', size === 'sm' && 'chat-markdown-sm')} data-streaming={streaming || undefined}>
      {splitBlocks(content).map((block, index) => <Block key={index} text={block} />)}
    </div>
  )
})
