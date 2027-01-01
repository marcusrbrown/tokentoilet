#!/usr/bin/env tsx

// Loads every story and docs page of the static Storybook build in headless Chromium and fails on a
// render error, an uncaught exception, a blank page or a request that leaves the local server.
// Run `pnpm build-storybook` first.

import {readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {availableParallelism} from 'node:os'
import {extname, join, normalize, resolve} from 'node:path'
import {chromium, type Browser} from '@playwright/test'
import {consola} from 'consola'

interface Entry {
  id: string
  type: 'story' | 'docs'
  title: string
  name: string
}

/** Stories that are meant to show nothing. One that starts showing something fails the check. */
const RENDERS_NOTHING = new Set([
  // The modal is closed.
  'web3-tokendetail--closed-modal',
  'web3-walletconnectionmodal--closed',
  // NetworkSwitcher returns null until a wallet is connected, and no story connects one.
  'web3-networkswitcher--default',
  'web3-networkswitcher--current-network-only',
])

const TIMEOUT = 20_000
// A build that is broken everywhere would otherwise wait out the timeout once per entry.
const MAX_FAILURES = 10
const STATIC_DIR = resolve(process.argv[2] ?? 'storybook-static')
const CONTENT_TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}

// Runs in the page before Storybook does, to record how each render ends.
const recordRenderEvents = () => {
  const events: {name: string; detail: string}[] = []
  let channel: {on: (name: string, listener: (payload?: Record<string, unknown>) => void) => void}
  Object.assign(window, {renderEvents: events})
  Object.defineProperty(window, '__STORYBOOK_ADDONS_CHANNEL__', {
    configurable: true,
    get: () => channel,
    set: (value: typeof channel) => {
      channel = value
      for (const name of [
        'docsRendered',
        'storyFinished',
        'storyThrewException',
        'storyErrored',
        'storyMissing',
        'playFunctionThrewException',
        'unhandledErrorsWhilePlaying',
      ]) {
        channel.on(name, payload => {
          const detail = payload?.status ?? payload?.message ?? payload?.description ?? ''
          events.push({name, detail: typeof detail === 'string' ? detail : ''})
        })
      }
    },
  })
}

// Whether anything is painted by the story itself (inside the preview decorator, or portalled into
// the body) or, on a docs page, whether there is any text.
const hasContent = (type: Entry['type']): boolean => {
  if (type === 'docs') return (document.querySelector('#storybook-docs')?.textContent.trim() ?? '') !== ''

  const paints = (element: Element): boolean => {
    const box = element.getBoundingClientRect()
    if (box.width === 0 || box.height === 0 || !element.checkVisibility({visibilityProperty: true})) return false
    if (element.matches('img, svg, canvas, input, select, textarea, video, iframe')) return true
    if (
      [...element.childNodes].some(node => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '')
    ) {
      return true
    }
    const style = getComputedStyle(element)
    return (
      style.backgroundColor !== 'rgba(0, 0, 0, 0)' ||
      style.backgroundImage !== 'none' ||
      style.boxShadow !== 'none' ||
      Number.parseFloat(style.borderTopWidth) > 0
    )
  }
  // AppKit always appends its own <w3m-modal> to the body.
  const portals = [...document.body.children].filter(
    element =>
      !['storybook-root', 'storybook-docs'].includes(element.id) &&
      !/(?:^|\s)sb-/.test(element.className) &&
      !['SCRIPT', 'W3M-MODAL'].includes(element.tagName),
  )
  return [
    ...document.querySelectorAll('#storybook-root [data-theme] *'),
    ...portals.flatMap(element => [element, ...element.querySelectorAll('*')]),
  ].some(paints)
}

async function checkEntry(browser: Browser, origin: string, entry: Entry): Promise<string[]> {
  const problems = new Set<string>()
  const context = await browser.newContext()
  await context.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin === origin) return route.continue()
    problems.add(`tried to reach ${url.host}`)
    return route.abort()
  })
  await context.routeWebSocket(/.*/, async socket => {
    problems.add(`tried to reach ${new URL(socket.url()).host}`)
    await socket.close()
  })

  try {
    const page = await context.newPage()
    page.on('pageerror', error => problems.add(`uncaught ${error.name}: ${error.message}`))
    // tsx wraps named functions in a `__name` helper, which the functions sent to the page still call.
    await page.addInitScript('globalThis.__name = target => target')
    await page.addInitScript(recordRenderEvents)
    await page.goto(`${origin}/iframe.html?id=${entry.id}&viewMode=${entry.type}`, {timeout: TIMEOUT})

    await page.waitForFunction(
      type =>
        (window as unknown as {renderEvents: {name: string}[]}).renderEvents.some(event =>
          type === 'docs' ? event.name === 'docsRendered' : event.name !== 'docsRendered',
        ) || document.body.classList.contains('sb-show-errordisplay'),
      entry.type,
      {timeout: TIMEOUT},
    )
    // Let effects run, so that an exception thrown just after the first paint is still seen.
    await page.waitForTimeout(250)

    const {events, errorText} = await page.evaluate(() => ({
      events: (window as unknown as {renderEvents: {name: string; detail: string}[]}).renderEvents,
      errorText: document.body.classList.contains('sb-show-errordisplay')
        ? (document.querySelector('#error-message')?.textContent ?? 'Storybook shows its error screen')
        : undefined,
    }))
    if (errorText !== undefined) problems.add(`render error: ${errorText.trim().split('\n')[0]}`)
    for (const {name, detail} of events) {
      if (name === 'docsRendered' || (name === 'storyFinished' && detail === 'success')) continue
      problems.add(`${name}: ${detail}`)
    }

    if (errorText === undefined) {
      if (RENDERS_NOTHING.has(entry.id)) {
        if (await page.evaluate(hasContent, entry.type)) {
          problems.add('renders something now: remove it from RENDERS_NOTHING')
        }
      } else {
        await page.waitForFunction(hasContent, entry.type, {timeout: 5000}).catch(() => problems.add('blank page'))
      }
    }
  } catch (error) {
    problems.add(`did not finish rendering: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`)
  } finally {
    await context.close()
  }

  return [...problems]
}

async function main(): Promise<void> {
  const index = JSON.parse(await readFile(join(STATIC_DIR, 'index.json'), 'utf8')) as {entries: Record<string, Entry>}
  const entries = Object.values(index.entries)
  const docs = entries.filter(entry => entry.type === 'docs').length
  const stories = entries.length - docs
  if (stories === 0 || docs === 0) {
    throw new Error(`${STATIC_DIR}/index.json lists ${stories} stories and ${docs} docs pages; both should be there`)
  }
  const unknown = [...RENDERS_NOTHING].filter(id => !(id in index.entries))
  if (unknown.length > 0) throw new Error(`RENDERS_NOTHING lists stories that do not exist: ${unknown.join(', ')}`)

  // Launched before the server listens: if the browser is missing, nothing is left to keep Node alive.
  const browser = await chromium.launch()
  const server = createServer((request, response) => {
    const {pathname} = new URL(request.url ?? '/', 'http://localhost')
    readFile(join(STATIC_DIR, normalize(pathname))).then(
      body => response.writeHead(200, {'content-type': CONTENT_TYPES[extname(pathname)] ?? ''}).end(body),
      () => response.writeHead(404).end(),
    )
  })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('The static server has no port')
  const origin = `http://127.0.0.1:${address.port}`

  const started = Date.now()
  const failures: string[] = []
  try {
    const queue = entries.values()
    const worker = async () => {
      for (const entry of queue) {
        if (failures.length >= MAX_FAILURES) return
        const problems = await checkEntry(browser, origin, entry)
        if (problems.length > 0) {
          failures.push(`${entry.id} (${entry.title} › ${entry.name})\n    ${problems.join('\n    ')}`)
        }
      }
    }
    await Promise.all(Array.from({length: Math.min(4, availableParallelism())}, worker))
  } finally {
    server.close()
    await browser.close()
  }

  const seconds = Math.round((Date.now() - started) / 1000)
  if (failures.length > 0) {
    const stopped = failures.length >= MAX_FAILURES ? ', stopped early' : ''
    consola.error(`${failures.length} entries failed (${seconds}s${stopped}):\n${failures.sort().join('\n')}`)
    process.exitCode = 1
    return
  }
  consola.success(`All ${stories} stories and ${docs} docs pages render (${seconds}s)`)
}

main().catch((error: unknown) => {
  consola.error(error)
  process.exitCode = 1
})
