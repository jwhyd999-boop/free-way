import { useEffect, useRef } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Link from '@tiptap/extension-link'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import Placeholder from '@tiptap/extension-placeholder'
import type { Block } from '../core'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** old block lists become one document, nothing is dropped */
export function blocksToHtml(blocks: Block[]): string {
  const out: string[] = []
  let list: string[] = []
  let tasks: string[] = []
  const flushList = () => { if (list.length) { out.push('<ul>' + list.join('') + '</ul>'); list = [] } }
  const flushTasks = () => { if (tasks.length) { out.push('<ul data-type="taskList">' + tasks.join('') + '</ul>'); tasks = [] } }
  for (const b of blocks) {
    const text = esc(b.text || '')
    if (b.type !== 'bullet') flushList()
    if (b.type !== 'todo') flushTasks()
    if (!text && b.type !== 'divider') continue
    if (b.type === 'h1') out.push('<h1>' + text + '</h1>')
    else if (b.type === 'h2') out.push('<h2>' + text + '</h2>')
    else if (b.type === 'quote') out.push('<blockquote><p>' + text + '</p></blockquote>')
    else if (b.type === 'code') out.push('<pre><code>' + text + '</code></pre>')
    else if (b.type === 'divider') out.push('<hr>')
    else if (b.type === 'bullet') list.push('<li><p>' + text + '</p></li>')
    else if (b.type === 'todo') tasks.push('<li data-type="taskItem" data-checked="' + (b.done ? 'true' : 'false') + '"><p>' + text + '</p></li>')
    else out.push('<p>' + text + '</p>')
  }
  flushList()
  flushTasks()
  return out.join('')
}

const Btn = (props: { on: boolean; label: string; title: string; onClick: () => void }) => (
  <button type="button" className={'md-b' + (props.on ? ' on' : '')} title={props.title}
    onMouseDown={e => { e.preventDefault(); props.onClick() }}>{props.label}</button>
)

export function NoteEditor(props: { html: string; onChange: (html: string) => void; placeholder?: string }) {
  const timer = useRef<number | null>(null)
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Link.configure({ openOnClick: false, autolink: true }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: props.placeholder || '…' })
    ],
    content: props.html || '<p></p>',
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML()
      if (timer.current) window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => props.onChange(html), 400)
    }
  })

  // the page changed under us: swap the document without touching the caret on every keystroke
  const last = useRef(props.html)
  useEffect(() => {
    if (!editor) return
    if (props.html !== last.current && props.html !== editor.getHTML()) {
      editor.commands.setContent(props.html || '<p></p>', { emitUpdate: false })
    }
    last.current = props.html
  }, [props.html, editor])

  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current) }, [])

  if (!editor) return null
  const c = editor.chain().focus()
  return (
    <div>
      <div className="md-bar">
        <Btn on={editor.isActive('bold')} label="B" title="bold" onClick={() => c.toggleBold().run()} />
        <Btn on={editor.isActive('italic')} label="I" title="italic" onClick={() => c.toggleItalic().run()} />
        <Btn on={editor.isActive('strike')} label="S" title="strike" onClick={() => c.toggleStrike().run()} />
        <Btn on={editor.isActive('code')} label="</>" title="code" onClick={() => c.toggleCode().run()} />
        <span className="md-sep" />
        <Btn on={editor.isActive('heading', { level: 1 })} label="H1" title="heading 1" onClick={() => c.toggleHeading({ level: 1 }).run()} />
        <Btn on={editor.isActive('heading', { level: 2 })} label="H2" title="heading 2" onClick={() => c.toggleHeading({ level: 2 }).run()} />
        <Btn on={editor.isActive('bulletList')} label="•" title="bullets" onClick={() => c.toggleBulletList().run()} />
        <Btn on={editor.isActive('orderedList')} label="1." title="numbered" onClick={() => c.toggleOrderedList().run()} />
        <Btn on={editor.isActive('taskList')} label="☑" title="checklist" onClick={() => c.toggleTaskList().run()} />
        <Btn on={editor.isActive('blockquote')} label='"' title="quote" onClick={() => c.toggleBlockquote().run()} />
        <Btn on={editor.isActive('codeBlock')} label="{ }" title="code block" onClick={() => c.toggleCodeBlock().run()} />
        <span className="md-sep" />
        <Btn on={editor.isActive('link')} label="🔗" title="link" onClick={() => {
          const url = window.prompt('https://…', 'https://')
          if (url) c.extendMarkRange('link').setLink({ href: url }).run()
          else c.unsetLink().run()
        }} />
        <Btn on={false} label="↺" title="undo" onClick={() => c.undo().run()} />
        <Btn on={false} label="↻" title="redo" onClick={() => c.redo().run()} />
      </div>
      <div className="card tiptap-card">
        <EditorContent editor={editor} />
      </div>
    </div>
  )
}
