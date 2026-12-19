// Windows-only temporary HTTPS demo for the Docker Desktop Kubernetes deployment.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn, execFile } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { promisify } from 'node:util'
import QRCode from 'qrcode'

const folder = fileURLToPath(new URL('../.local/public-demo/', import.meta.url))
const state = path.join(folder, 'running.json')
const local = 'http://localhost:31080',
  upstream = 'http://127.0.0.1:31080'
const exe = path.join(folder, 'cloudflared.exe')
const expected = '6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264'

// Only forward known application routes. Monitoring and cluster endpoints stay local.
export function createDemoServer(origin) {
  const publicName = new URL(origin).host
  const rate = new Map()
  const reset = setInterval(() => rate.clear(), 60000).unref()
  const allowed =
    /^\/(?:(?:pricing|demo|dashboard|login|admin|health|favicon\.ico|service\.webp|staff\/(?:waiter|kitchen)|food\/[0-9]+\.webp|dine\/[A-Za-z0-9_-]+|_next\/static\/[a-zA-Z0-9_.~+@/()%-]+|api\/(?:login|logout|password|demo|(?:manage|admin|guest|staff)(?:\/[A-Za-z0-9_-]+)?))\/?)?$/
  function finish(res, code, msg) {
    if (res.headersSent) {
      res.destroy()
      return
    }
    res.writeHead(code, {
      'content-type': 'text/plain',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex',
    })
    res.end(msg)
  }
  async function serve(req, res) {
    const raw = req.url,
      route = raw.split('?')[0],
      write = req.method === 'POST'
    if (
      !origin ||
      req.headers.host !== publicName ||
      !allowed.test(route) ||
      route.includes('..') ||
      /%(?!5B|5D)/i.test(route)
    )
      return finish(res, 404, 'Not found')
    if (req.headers['x-forwarded-proto'] !== 'https') {
      if (write) return finish(res, 403, 'HTTPS required')
      res.writeHead(308, { location: origin + raw })
      return res.end()
    }
    if (!['POST', 'GET', 'HEAD'].includes(req.method)) return finish(res, 405, 'Method not allowed')
    if (raw.length > 4096) return finish(res, 414, 'URL too long')
    if (
      write &&
      (!route.startsWith('/api/') ||
        req.headers.origin !== origin ||
        !/^application\/json\b/i.test(req.headers['content-type'] || ''))
    )
      return finish(res, 403, 'Invalid origin or content type')
    const ip = req.headers['cf-connecting-ip'] || 'anonymous',
      key = ip + (write ? ':post' : ':read')
    const n = (rate.get(key) || 0) + 1
    rate.set(key, n)
    if (n > (write ? 80 : 800)) return finish(res, 429, 'Too many requests')
    const headers = { 'accept-encoding': 'identity' }
    for (const name of [
      'cookie',
      'accept',
      'content-type',
      'accept-language',
      'rsc',
      'next-router-state-tree',
      'next-router-prefetch',
      'next-router-segment-prefetch',
      'next-url',
    ]) {
      if (req.headers[name]) headers[name] = req.headers[name]
    }
    let body
    if (write) {
      // The app also serves local users. Translate only after checking the public Origin.
      headers.origin = local
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 65536) return finish(res, 413, 'Request too large')
        chunks.push(chunk)
      }
      body = Buffer.concat(chunks)
    }
    const opts = {
      method: req.method,
      headers,
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(25000),
    }
    const r = await fetch(upstream + raw, opts)
    const out = {
      'x-robots-tag': 'noindex, nofollow, noarchive',
      'cache-control': 'private, no-store',
      'strict-transport-security': 'max-age=86400',
    }
    for (const k of [
      'content-type',
      'content-disposition',
      'vary',
      'referrer-policy',
      'x-content-type-options',
      'x-frame-options',
      'permissions-policy',
      'content-security-policy',
    ]) {
      if (r.headers.has(k)) out[k] = r.headers.get(k)
    }
    const cookies = r.headers.getSetCookie()
    if (cookies.length)
      out['set-cookie'] = cookies.map((v) => (/;\s*secure\b/i.test(v) ? v : v + '; Secure'))
    if (r.headers.has('location')) {
      const location = new URL(r.headers.get('location'), local)
      if (![local, upstream, origin].includes(location.origin))
        return finish(res, 502, 'Invalid redirect')
      out.location = origin + location.pathname + location.search + location.hash
    }
    if (route.startsWith('/_next/static/') && r.ok)
      out['cache-control'] = 'public, max-age=31536000, immutable'
    let bytes = Buffer.from(await r.arrayBuffer())
    if (r.ok && req.method === 'GET' && route === '/api/manage/workspace') {
      const w = JSON.parse(bytes)
      w.base = origin
      bytes = Buffer.from(JSON.stringify(w))
    }
    if (r.ok && req.method === 'GET' && route === '/api/manage/qr') {
      const q = new URL(raw, local).searchParams
      const ws = await fetch(
        upstream + '/api/manage/workspace?branch=' + encodeURIComponent(q.get('branch') || ''),
        opts,
      )
      if (!ws.ok) return finish(res, 403, 'Forbidden')
      const t = (await ws.json()).tables.find((v) => v.id === q.get('id'))
      if (!t) return finish(res, 404, 'Not found')
      bytes = await QRCode.toBuffer(origin + '/dine/' + t.token, { width: 720, margin: 4 })
    }
    res.writeHead(r.status, out)
    res.end(bytes)
  }
  const server = http.createServer(
    { headersTimeout: 10000, requestTimeout: 25000, maxHeaderSize: 16384 },
    (req, res) => serve(req, res).catch(() => finish(res, 502, 'DineSync is unavailable')),
  )
  server.maxConnections = 128
  server.on('close', () => clearInterval(reset))
  return server
}

// curl handles TLS on Windows. Pass the allocation to cloudflared once over
// loopback, keeping account data and the tunnel secret out of files and logs.
async function allocate() {
  const { stdout } = await promisify(execFile)(
    path.join(process.env.SystemRoot, 'System32', 'curl.exe'),
    [
      '-4',
      '--fail',
      '--silent',
      '--show-error',
      '--max-time',
      '40',
      '-X',
      'POST',
      '-H',
      'Content-Type: application/json',
      '-H',
      'Accept: application/json',
      'https://api.trycloudflare.com/tunnel',
    ],
    { encoding: 'buffer', windowsHide: true },
  )
  const data = JSON.parse(stdout).result
  if (!data || !/^[a-z0-9-]+\.trycloudflare\.com$/.test(data.hostname) || !data.secret)
    throw Error('Invalid Quick Tunnel allocation')
  const origin = 'https://' + data.hostname
  const key = randomBytes(24).toString('hex')
  const handoff = http.createServer((req, res) => {
    if (req.url !== '/' + key + '/tunnel' || req.method !== 'POST') {
      res.writeHead(404)
      return res.end()
    }
    res.setHeader('Connection', 'close')
    res.setHeader('Content-Type', 'application/json')
    res.end(stdout)
    handoff.close()
  })
  await new Promise((resolve) => handoff.listen(0, '127.0.0.1', resolve))
  setTimeout(() => handoff.close(), 30000).unref()
  return { origin, allocation: 'http://127.0.0.1:' + handoff.address().port + '/' + key }
}

async function start() {
  if (process.platform !== 'win32' || process.arch !== 'x64')
    throw Error('The demo helper requires Windows x64.')
  if (
    !fs.existsSync(exe) ||
    createHash('sha256').update(fs.readFileSync(exe)).digest('hex') !== expected
  )
    throw Error('Missing or incorrect cloudflared binary. See docs/DEPLOYMENT.md.')
  if (fs.existsSync(state)) {
    const previous = JSON.parse(fs.readFileSync(state, 'utf8'))
    if (Number.isSafeInteger(previous.tunnel) && previous.tunnel > 0) {
      let running = true
      try {
        process.kill(previous.tunnel, 0)
      } catch (e) {
        if (e.code !== 'ESRCH') throw e
        running = false
      }
      if (running)
        throw Error('A demo tunnel is already running. Check .local/public-demo/running.json.')
    }
  }
  const health = await fetch(upstream + '/health', {
    redirect: 'error',
    signal: AbortSignal.timeout(6000),
  })
  if (!health.ok || (await health.json()).ok !== true)
    throw Error('Start the local DineSync Kubernetes deployment first.')
  const { origin, allocation } = await allocate()
  const server = createDemoServer(origin)
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  const tunnel = spawn(
    exe,
    [
      'tunnel',
      '--quick-service',
      allocation,
      '--no-autoupdate',
      '--protocol',
      'http2',
      '--url',
      'http://127.0.0.1:' + port,
    ],
    { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true },
  )
  tunnel.once('error', () => {
    console.error('Unable to start cloudflared.')
    server.close()
    process.exitCode = 1
  })
  tunnel.once('spawn', () => {
    fs.writeFileSync(
      state,
      JSON.stringify({ gateway: process.pid, tunnel: tunnel.pid, port, origin }, null, 2),
    )
  })
  function message(chunk) {
    const text = chunk.toString()
    if (text.includes('Registered tunnel connection')) console.log('Public DineSync demo', origin)
    if (text.includes(' ERR ')) console.error('Cloudflare reported a connection error.')
  }
  tunnel.stdout.on('data', message)
  tunnel.stderr.on('data', message)
  process.once('SIGINT', () => tunnel.kill())
  process.once('SIGTERM', () => tunnel.kill())
  tunnel.once('exit', (code) => {
    server.close()
    process.exitCode = code || 0
  })
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  start().catch((e) => {
    console.error('Demo startup failed.', e.message)
    process.exitCode = 1
  })
}
