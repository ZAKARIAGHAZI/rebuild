import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { apiFor } from '../api'
import { ApiError, isAbort } from '../api/errors'
import { USER_IDS, type Api, type Me, type UserId } from '../api/types'

const STORAGE_KEY = 'rebuild.demoUser'

export type MeState =
  | { status: 'loading' }
  | { status: 'ok'; me: Me }
  | { status: 'error'; error: ApiError }

interface IdentityValue {
  userId: UserId
  api: Api
  me: MeState
  setUserId(next: UserId): void
  /** True while a write is in flight; the selector is locked so a write cannot change owner mid-flight. */
  writing: boolean
  trackWrite<T>(promise: Promise<T>): Promise<T>
  /** Returns true while `userId` is still the selected identity. Used to drop stale responses. */
  isCurrent(userId: UserId): boolean
}

const IdentityContext = createContext<IdentityValue | null>(null)

function initialUser(): UserId {
  const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null
  return USER_IDS.includes(saved as UserId) ? (saved as UserId) : 'atlas-amine'
}

export function IdentityProvider({ children }: { children: ReactNode }) {
  const [userId, setUser] = useState<UserId>(initialUser)
  const [me, setMe] = useState<MeState>({ status: 'loading' })
  const [writes, setWrites] = useState(0)
  const currentRef = useRef(userId)
  useLayoutEffect(() => { currentRef.current = userId }, [userId])
  const api = useMemo(() => apiFor(userId), [userId])

  useEffect(() => {
    const controller = new AbortController()
    setMe({ status: 'loading' })
    api.me(controller.signal).then(
      (result) => { if (!controller.signal.aborted) setMe({ status: 'ok', me: result }) },
      (error: unknown) => {
        if (isAbort(error) || controller.signal.aborted) return
        setMe({ status: 'error', error: error instanceof ApiError ? error : new ApiError('INTERNAL_ERROR', String(error), null) })
      },
    )
    return () => controller.abort()
  }, [api])

  const setUserId = useCallback((next: UserId) => {
    localStorage.setItem(STORAGE_KEY, next)
    setUser(next)
  }, [])

  const trackWrite = useCallback(<T,>(promise: Promise<T>) => {
    setWrites((n) => n + 1)
    return promise.finally(() => setWrites((n) => n - 1))
  }, [])

  const isCurrent = useCallback((id: UserId) => currentRef.current === id, [])

  const value = useMemo<IdentityValue>(
    () => ({ userId, api, me, setUserId, writing: writes > 0, trackWrite, isCurrent }),
    [userId, api, me, setUserId, writes, trackWrite, isCurrent],
  )
  return <IdentityContext.Provider value={value}>{children}</IdentityContext.Provider>
}

export function useIdentity(): IdentityValue {
  const value = useContext(IdentityContext)
  if (!value) throw new Error('useIdentity must be used inside IdentityProvider')
  return value
}
