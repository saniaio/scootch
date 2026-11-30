#!/usr/bin/env node
// npx scootch mcp [--dir .notes]: Scootch's MCP server, for an agent to read and resolve the notes (mcp.js)
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { runMcp } from './mcp.js'

const [command, ...args] = process.argv.slice(2)
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

if (command === 'mcp') {
  const at = args.indexOf('--dir')
  await runMcp({ version, ...(at !== -1 && args[at + 1] ? { dir: path.resolve(args[at + 1]) } : {}) })
} else {
  console.log(`scootch ${version}

  scootch mcp [--dir <folder>]   Run Scootch's MCP server, so an agent can read, answer and resolve
                                 the notes in <folder> (default: .notes here). Run it from your app's
                                 folder, e.g.  claude mcp add scootch -- npx scootch mcp`)
  process.exit(command ? 1 : 0)
}
