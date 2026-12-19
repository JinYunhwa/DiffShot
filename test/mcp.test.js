import test from 'node:test'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  mkdirSync,
  copyFileSync,
} from 'node:fs'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
test('MCP restricts image review to known IDs', async (t) => {
  const cwd = mkdtempSync(resolve(tmpdir(), 'diffshot-mcp-'))
  const client = new Client({ name: 'test', version: '1' })
  t.after(async () => {
    await client.close()
    rmSync(cwd, { recursive: true, force: true })
  })
  const root = resolve(cwd, '.diffshot')
  for (const dir of ['baseline', 'results'])
    mkdirSync(resolve(root, dir), { recursive: true })
  for (const file of ['baseline/A', 'results/A', 'results/A.diff'])
    copyFileSync('demo/before.png', resolve(root, file + '.png'))
  writeFileSync(resolve(root, 'results/summary.json'), '[{"id":"A","rate":0}]')
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [resolve('mcp.js')],
      cwd,
    }),
  )
  assert.equal((await client.listTools()).tools.length, 2)
  const review = (id) =>
    client.callTool({ name: 'diffshot_review', arguments: { id } })
  assert.equal((await review('A')).content.length, 4)
  assert.ok((await review('B')).isError)
  assert.equal((await client.listPrompts()).prompts.length, 1)
})
