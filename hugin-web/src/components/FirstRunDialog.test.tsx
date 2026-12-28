import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FYLKER } from '../lib/fylker'
import { TestQueryProvider } from '../test-utils'
import { FirstRunDialog } from './FirstRunDialog'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

const kommuner = [
  { number: '3405', name: 'Lillehammer' },
  { number: '3403', name: 'Hamar' },
  { number: '3909', name: 'Larvik' },
]

const innlandetConfig = {
  municipalities: [
    { name: 'Hamar', number: '3403' },
    { name: 'Lillehammer', number: '3405' },
  ],
  fylker: [],
  allOfNorway: false,
}

/** Fake server for the dialog's four calls. `put` decides the PUT outcome; `kommunerDown`
 * makes /api/kommuner fail so the dialog degrades to fylke-only. */
function fakeServer(
  opts: {
    put?: 'ok' | 'fail'
    /** The PUT answers only once this resolves. */
    putAfter?: Promise<void>
    /** The scope answers only once this resolves. */
    scopeAfter?: Promise<void>
    kommunerDown?: boolean
    kommunerPending?: boolean
    scopePending?: boolean
    scopeDown?: boolean
    scope?: typeof innlandetConfig
  } = {}
) {
  const calls: { url: string; method: string; body?: unknown }[] = []
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString()
    const method = init?.method ?? 'GET'
    calls.push({ url, method, body: init?.body ? JSON.parse(init.body as string) : undefined })
    if (url === '/api/config/discovery' && method === 'GET') {
      if (opts.scopePending) return new Promise<Response>(() => {})
      if (opts.scopeDown) return Promise.resolve(jsonResponse({ title: 'Nede' }, 500))
      const answer = () => jsonResponse(opts.scope ?? innlandetConfig)
      return opts.scopeAfter ? opts.scopeAfter.then(answer) : Promise.resolve(answer())
    }
    if (url === '/api/kommuner') {
      if (opts.kommunerPending) return new Promise<Response>(() => {})
      return opts.kommunerDown
        ? Promise.resolve(jsonResponse({ title: 'Registeret er nede' }, 503))
        : Promise.resolve(jsonResponse(kommuner))
    }
    if (url === '/api/config/discovery' && method === 'PUT') {
      const answer = () =>
        opts.put === 'fail'
          ? jsonResponse({ title: 'Kunne ikke skrive hugin.json' }, 500)
          : jsonResponse(innlandetConfig)
      return opts.putAfter ? opts.putAfter.then(answer) : Promise.resolve(answer())
    }
    if (url === '/api/sync' && method === 'POST')
      return Promise.resolve(new Response(null, { status: 202 }))
    return Promise.reject(new Error(`unhandled ${method} ${url}`))
  })
  vi.stubGlobal('fetch', fetchMock)
  return calls
}

afterEach(() => vi.unstubAllGlobals())

describe('FirstRunDialog v2', () => {
  it('prefills the cascade from the server scope and lists the fylke’s kommuner', async () => {
    fakeServer()
    render(
      <TestQueryProvider>
        <FirstRunDialog open onSaveFocus={() => {}} onDone={() => {}} onDismiss={() => {}} />
      </TestQueryProvider>
    )

    expect(await screen.findByRole('group', { name: 'Kommuner i Innlandet' })).toBeInTheDocument()
    expect(screen.getByLabelText('Fylke')).toHaveValue('34')
    expect(within(screen.getByLabelText('Fylke')).getAllByRole('option')).toHaveLength(
      FYLKER.size + 1
    )
    expect(screen.getByRole('checkbox', { name: 'Hamar' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Lillehammer' })).toBeChecked()
  })

  it('Start PUTs the scope, seeds the focus, triggers a sync and reports done', async () => {
    const calls = fakeServer()
    const user = userEvent.setup()
    const onSaveFocus = vi.fn()
    const onDone = vi.fn()
    render(
      <TestQueryProvider>
        <FirstRunDialog open onSaveFocus={onSaveFocus} onDone={onDone} onDismiss={() => {}} />
      </TestQueryProvider>
    )
    await screen.findByRole('group', { name: 'Kommuner i Innlandet' })

    await user.click(screen.getByRole('checkbox', { name: 'Hamar' })) // leaves only Lillehammer
    await user.click(screen.getByRole('checkbox', { name: 'Utvikling' }))
    await user.click(screen.getByRole('button', { name: 'Start' }))

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    const put = calls.find((c) => c.method === 'PUT')
    expect(put?.body).toEqual({ municipalityNumbers: ['3405'], fylker: [], allOfNorway: false })
    expect(onSaveFocus).toHaveBeenCalledWith(
      { regions: [{ fylke: '34', kommuner: ['3405'] }], categories: ['Utvikling'] },
      { persist: true }
    )
    expect(calls.some((c) => c.url === '/api/sync' && c.method === 'POST')).toBe(true)
  })

  it('Start with several kommuner ticked seeds all of them, so the lens no longer collapses to the fylke', async () => {
    fakeServer()
    const user = userEvent.setup()
    const onSaveFocus = vi.fn()
    const onDone = vi.fn()
    render(
      <TestQueryProvider>
        <FirstRunDialog open onSaveFocus={onSaveFocus} onDone={onDone} onDismiss={() => {}} />
      </TestQueryProvider>
    )
    await screen.findByRole('group', { name: 'Kommuner i Innlandet' })

    await user.click(screen.getByRole('button', { name: 'Start' }))

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    expect(onSaveFocus).toHaveBeenCalledWith(
      { regions: [{ fylke: '34', kommuner: ['3403', '3405'] }], categories: [] },
      { persist: true }
    )
  })

  it('a failed PUT still seeds the focus, shows a retryable alert and stays open', async () => {
    fakeServer({ put: 'fail' })
    const user = userEvent.setup()
    const onSaveFocus = vi.fn()
    const onDone = vi.fn()
    render(
      <TestQueryProvider>
        <FirstRunDialog open onSaveFocus={onSaveFocus} onDone={onDone} onDismiss={() => {}} />
      </TestQueryProvider>
    )
    await screen.findByRole('group', { name: 'Kommuner i Innlandet' })

    await user.click(screen.getByRole('button', { name: 'Start' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Kunne ikke lagre dekningen: Kunne ikke skrive hugin.json'
    )
    expect(onSaveFocus).toHaveBeenCalledTimes(1)
    expect(onSaveFocus).toHaveBeenCalledWith(
      { regions: [{ fylke: '34', kommuner: ['3403', '3405'] }], categories: [] },
      { persist: false }
    )
    expect(onDone).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled()
  })

  it('degrades to fylke-only when /api/kommuner is unreachable', async () => {
    fakeServer({ kommunerDown: true })
    render(
      <TestQueryProvider>
        <FirstRunDialog open onSaveFocus={() => {}} onDone={() => {}} onDismiss={() => {}} />
      </TestQueryProvider>
    )

    expect(await screen.findByText(/Kommunelisten er ikke tilgjengelig/)).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /Kommuner i/ })).not.toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Kategorier' })).toBeInTheDocument()
  })

  it('saves the fylke alone when /api/kommuner is unreachable', async () => {
    // The prefilled kommuner have no checkboxes in this mode, so they are invisible and
    // un-clearable. Sending them would only earn a 503 the user cannot act on. The fylke is
    // what the dialog actually shows, so the fylke is what gets saved.
    const calls = fakeServer({ kommunerDown: true })
    const user = userEvent.setup()
    const onSaveFocus = vi.fn()
    const onDone = vi.fn()
    render(
      <TestQueryProvider>
        <FirstRunDialog open onSaveFocus={onSaveFocus} onDone={onDone} onDismiss={() => {}} />
      </TestQueryProvider>
    )
    await screen.findByText(/Kommunelisten er ikke tilgjengelig/)

    await user.click(screen.getByRole('button', { name: 'Start' }))

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({
      municipalityNumbers: [],
      fylker: ['34'],
      allOfNorway: false,
    })
    expect(onSaveFocus).toHaveBeenCalledWith(
      { regions: [{ fylke: '34', kommuner: [] }], categories: [] },
      { persist: true }
    )
  })

  it('Start stays disabled while the kommune list is still loading', async () => {
    // Before the list settles the cascade cannot tell "no list" from "not yet". Start in
    // that window would have saved the fylke alone, silently dropping the prefilled kommuner.
    fakeServer({ kommunerPending: true })
    render(
      <TestQueryProvider>
        <FirstRunDialog open onSaveFocus={() => {}} onDone={() => {}} onDismiss={() => {}} />
      </TestQueryProvider>
    )

    await waitFor(() => expect(screen.getByLabelText('Fylke')).toHaveValue('34'))

    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled()
    expect(screen.queryByText(/Kommunelisten er ikke tilgjengelig/)).not.toBeInTheDocument()
  })

  it('Start stays disabled while the current scope is still loading', async () => {
    // Until the scope arrives nothing has been chosen; Start before that would write a scope
    // the user never picked.
    fakeServer({ scopePending: true })
    render(
      <TestQueryProvider>
        <FirstRunDialog open onSaveFocus={() => {}} onDone={() => {}} onDismiss={() => {}} />
      </TestQueryProvider>
    )

    await screen.findByLabelText('Fylke')

    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled()
  })

  it('a region cannot be picked before the saved scope arrives, so the scope never overwrites a pick', async () => {
    let answerScope = () => {}
    const scopeAfter = new Promise<void>((resolve) => {
      answerScope = resolve
    })
    fakeServer({ scopeAfter })
    const user = userEvent.setup()
    render(
      <TestQueryProvider>
        <FirstRunDialog open onSaveFocus={() => {}} onDone={() => {}} onDismiss={() => {}} />
      </TestQueryProvider>
    )
    const select = await screen.findByLabelText('Fylke')
    expect(select).toBeDisabled()

    answerScope()

    await waitFor(() => expect(select).toBeEnabled())
    expect(select).toHaveValue('34')
    await user.selectOptions(select, 'Vestfold')
    expect(select).toHaveValue('39')
  })

  it('reopens clean: no old save error, region or category while the scope loads', async () => {
    fakeServer({ put: 'fail' })
    const user = userEvent.setup()
    const dialog = (open: boolean) => (
      <TestQueryProvider>
        <FirstRunDialog open={open} onSaveFocus={() => {}} onDone={() => {}} onDismiss={() => {}} />
      </TestQueryProvider>
    )
    const { rerender } = render(dialog(true))
    await screen.findByRole('group', { name: 'Kommuner i Innlandet' })
    await user.click(screen.getByRole('checkbox', { name: 'Utvikling' }))
    await user.click(screen.getByRole('button', { name: 'Start' }))
    await screen.findByRole('alert')

    rerender(dialog(false))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    fakeServer({ scopePending: true })
    rerender(dialog(true))

    await screen.findByLabelText('Fylke')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /Kommuner i/ })).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Utvikling' })).not.toBeChecked()
  })

  it.each(['ok', 'fail'] as const)(
    'a save from an earlier visit (%s) leaves a reopened dialog alone',
    async (put) => {
      let answerPut = () => {}
      const putAfter = new Promise<void>((resolve) => {
        answerPut = resolve
      })
      fakeServer({ put, putAfter })
      const user = userEvent.setup()
      const onDone = vi.fn()
      const dialog = (open: boolean) => (
        <TestQueryProvider>
          <FirstRunDialog open={open} onSaveFocus={() => {}} onDone={onDone} onDismiss={() => {}} />
        </TestQueryProvider>
      )
      const { rerender } = render(dialog(true))
      await screen.findByRole('group', { name: 'Kommuner i Innlandet' })
      await user.click(screen.getByRole('button', { name: 'Start' }))
      rerender(dialog(false))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      rerender(dialog(true))
      await screen.findByRole('group', { name: 'Kommuner i Innlandet' })
      expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled()

      answerPut()

      // Start unlocks when the old save has settled, so everything it does has happened.
      await waitFor(() => expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled())
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(onDone).not.toHaveBeenCalled()
    }
  )

  it('opens on a placeholder after a reset: all of Norway is never preselected', async () => {
    // An empty scope reads as all of Norway in the draft, the slowest sync there is; Start on
    // it unchanged would fetch the whole country.
    const user = userEvent.setup()
    const calls = fakeServer({ scope: { municipalities: [], fylker: [], allOfNorway: false } })
    render(
      <TestQueryProvider>
        <FirstRunDialog open onSaveFocus={() => {}} onDone={() => {}} onDismiss={() => {}} />
      </TestQueryProvider>
    )
    const select = await screen.findByLabelText('Fylke')
    await waitFor(() =>
      expect(within(select).getByRole('option', { selected: true })).toHaveTextContent(
        'Velg fylke …'
      )
    )
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled()

    await user.selectOptions(select, 'Hele landet')
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Start' }))

    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true))
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({
      municipalityNumbers: [],
      fylker: [],
      allOfNorway: true,
    })
  })

  it('a saved all-of-Norway scope opens as that choice, ready to start', async () => {
    fakeServer({ scope: { municipalities: [], fylker: [], allOfNorway: true } })
    render(
      <TestQueryProvider>
        <FirstRunDialog open onSaveFocus={() => {}} onDone={() => {}} onDismiss={() => {}} />
      </TestQueryProvider>
    )
    await waitFor(() => expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled())
    expect(
      within(screen.getByLabelText('Fylke')).getByRole('option', { selected: true })
    ).toHaveTextContent('Hele landet')
  })

  it('asks for a region when the current scope could not be read', async () => {
    fakeServer({ scopeDown: true })
    render(
      <TestQueryProvider>
        <FirstRunDialog open onSaveFocus={() => {}} onDone={() => {}} onDismiss={() => {}} />
      </TestQueryProvider>
    )
    const select = await screen.findByLabelText('Fylke')
    await waitFor(() =>
      expect(within(select).getByRole('option', { selected: true })).toHaveTextContent(
        'Velg fylke …'
      )
    )
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled()
  })

  it('calls onDismiss (nothing else) on Escape', async () => {
    const user = userEvent.setup()
    const calls = fakeServer()
    const onDismiss = vi.fn()
    const onSaveFocus = vi.fn()
    render(
      <TestQueryProvider>
        <FirstRunDialog open onSaveFocus={onSaveFocus} onDone={() => {}} onDismiss={onDismiss} />
      </TestQueryProvider>
    )
    await screen.findByRole('group', { name: 'Kommuner i Innlandet' })

    await user.keyboard('{Escape}')

    expect(onDismiss).toHaveBeenCalledTimes(1)
    expect(onSaveFocus).not.toHaveBeenCalled()
    expect(calls.some((c) => c.method === 'PUT')).toBe(false)
  })
})
