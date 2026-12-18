import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'

test('an agent can start a local server with a clean protocol stream', async () => {
  const client = new Client({name: 'stdio-test', version: '1.0.0'})
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('../src/stdio.ts',import.meta.url))],
  })
  try {
    await client.connect(transport)
    await client.ping()
    const {tools} = await client.listTools()
    assert.ok(tools.some(t => t.name === 'run_radar'))
  } finally {
    await client.close()
  }
})
