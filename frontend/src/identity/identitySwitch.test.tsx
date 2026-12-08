import { act, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Api, MaterialLot, UserId } from '../api/types'
import { useResource } from '../hooks/useResource'
import { IdentityProvider, useIdentity } from './IdentityContext'

// Controllable fake API: each listLots call is resolved manually by the test.
const pending: { user: UserId; resolve: (lots: MaterialLot[]) => void; signal?: AbortSignal }[] = []
vi.mock('../api', () => ({
  USE_FIXTURES: false,
  API_BASE_URL: 'test',
  apiFor: (user: UserId): Api => ({
    me: async () => ({ userId: user, orgId: user.startsWith('atlas') ? 'Org1MSP' : 'Org2MSP', organizationName: 'x' }),
    listLots: (signal?: AbortSignal) => new Promise((resolve) => { pending.push({ user, resolve, signal }) }),
    readLot: vi.fn(), lotHistory: vi.fn(), createLot: vi.fn(), reserveLot: vi.fn(), confirmPickup: vi.fn(),
  }) as unknown as Api,
}))

const lotFor = (title: string) => ({ id: title, title }) as MaterialLot

function Probe() {
  const { setUserId } = useIdentity()
  const [lots] = useResource((api, signal) => api.listLots(signal), 'lots')
  return (
    <>
      <p data-testid="lots">{lots.status === 'ok' ? lots.data.map((l) => l.title).join(',') : lots.status}</p>
      <button onClick={() => setUserId('jadida-hiba')}>switch</button>
    </>
  )
}

describe('identity switch', () => {
  beforeEach(() => { pending.length = 0; localStorage.clear() })

  it('aborts the previous identity request and ignores its late response', async () => {
    render(<IdentityProvider><Probe /></IdentityProvider>)
    await waitFor(() => expect(pending.some((p) => p.user === 'atlas-amine')).toBe(true))
    const amine = pending.filter((p) => p.user === 'atlas-amine').at(-1)!

    act(() => screen.getByText('switch').click())
    await waitFor(() => expect(pending.some((p) => p.user === 'jadida-hiba')).toBe(true))
    expect(amine.signal?.aborted).toBe(true)

    const hiba = pending.filter((p) => p.user === 'jadida-hiba').at(-1)!
    await act(async () => { hiba.resolve([lotFor('hiba-view')]) })
    // The stale Amine response arrives last and must not overwrite Hiba's screen.
    await act(async () => { amine.resolve([lotFor('amine-view')]) })
    expect(screen.getByTestId('lots').textContent).toBe('hiba-view')
  })
})
