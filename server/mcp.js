// Scootch's MCP server: lets an agent (Claude Code, or any MCP client) read the notes left with Scootch,
// answer them and mark them resolved. It reads and writes the same .notes/notes.json as the dev server,
// so run it from the app's folder:
//   claude mcp add scootch -- npx scootch mcp
// It speaks MCP over stdio (one JSON-RPC message per line) and needs nothing beyond Node. While it runs it
// keeps its pid in .notes/mcp.json, so Scootch's Settings can show it's connected.
import { promises as fs, rmSync } from 'node:fs'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { createStore } from './store.js'

const VERSIONS = ['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25']
const LATEST = '2025-06-18'

const INSTRUCTIONS = `Scootch is a design inspector in the app's dev build. People pick elements on the page and leave notes on them: comments, sketches, and adjustments (CSS values changed live, written as "property: from → to").
Each note has the page it was left on, the element's CSS path, its React components, and sometimes the breakpoint it was written at. Work on the open notes: make the change in the code, then resolve the note with a short reply saying what you did. Reply without resolving to ask a question.`

const TOOLS = [
  {
    name: 'list_notes',
    description: 'The notes left with Scootch, oldest first. Open ones by default.',
    inputSchema: {
      type: 'object',
      properties: {
        page: { type: 'string', description: 'Only the notes on this page path, e.g. "/settings"' },
        status: { type: 'string', enum: ['open', 'resolved', 'all'], description: 'Which notes (default: open)' },
      },
    },
  },
  {
    name: 'resolve_note',
    description: 'Mark a note resolved, with a reply saying what was done. The reply shows under the note in Scootch.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, reply: { type: 'string', description: 'What was done, in a sentence' } },
      required: ['id', 'reply'],
    },
  },
  {
    name: 'reply_to_note',
    description: 'Reply to a note and leave it open, e.g. to ask a question.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, reply: { type: 'string' } },
      required: ['id', 'reply'],
    },
  },
]

const text = (value) => ({ content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }] })
const failed = (message) => ({ content: [{ type: 'text', text: message }], isError: true })

async function call(store, name, args = {}) {
  if (name === 'list_notes') {
    const status = args.status ?? 'open'
    const notes = (await store.list(args.page)).filter((n) => status === 'all' || (n.status ?? 'open') === status)
    // Sketch strokes are long lists of points that say little to an agent: leave them out
    return text(notes.map(({ strokes, ...n }) => (strokes ? { ...n, sketch: `${strokes.length} strokes` } : n)))
  }
  if (name === 'resolve_note' || name === 'reply_to_note') {
    if (!args.id || typeof args.reply !== 'string') return failed('Give the note’s id and a reply')
    const patch = name === 'resolve_note' ? { status: 'resolved', reply: args.reply } : { reply: args.reply }
    const note = await store.update(args.id, patch)
    return note ? text(`Done: ${note.id} ${name === 'resolve_note' ? 'resolved' : 'answered'}`) : failed(`No note with the id ${args.id}`)
  }
  return failed(`No tool called ${name}`)
}

// dir: where the notes are (default .notes in the folder it's run from)
export async function runMcp({ dir = path.join(process.cwd(), '.notes'), version = '0.0.0', input = process.stdin, output = process.stdout } = {}) {
  const store = createStore({ dir })
  const send = (message) => output.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n')

  // Say it's running, and stop saying so when it ends
  const mcpFile = path.join(dir, 'mcp.json')
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(mcpFile, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }) + '\n')
  const done = () => {
    try {
      rmSync(mcpFile, { force: true })
    } catch {}
  }
  process.once('exit', done)
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => process.exit(0))

  const lines = createInterface({ input })
  lines.on('line', async (line) => {
    if (!line.trim()) return
    let msg
    try {
      msg = JSON.parse(line)
    } catch {
      return send({ id: null, error: { code: -32700, message: 'Parse error' } })
    }
    const { id, method, params } = msg
    if (id === undefined) return // a notification (initialized, cancelled): nothing to answer
    try {
      if (method === 'initialize') {
        const asked = params?.protocolVersion
        return send({
          id,
          result: {
            protocolVersion: VERSIONS.includes(asked) ? asked : LATEST,
            capabilities: { tools: {} },
            serverInfo: { name: 'scootch', version },
            instructions: INSTRUCTIONS,
          },
        })
      }
      if (method === 'ping') return send({ id, result: {} })
      if (method === 'tools/list') return send({ id, result: { tools: TOOLS } })
      if (method === 'tools/call') return send({ id, result: await call(store, params?.name, params?.arguments) })
      send({ id, error: { code: -32601, message: `Method not found: ${method}` } })
    } catch (e) {
      send({ id, error: { code: -32603, message: String(e?.message ?? e) } })
    }
  })
  await new Promise((resolve) => lines.on('close', resolve))
  done()
}
