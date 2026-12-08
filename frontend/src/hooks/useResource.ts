import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ApiError, isAbort } from '../api/errors'
import type { Api } from '../api/types'
import { useIdentity } from '../identity/IdentityContext'

export type Resource<T> =
  | { status: 'loading'; data?: T }
  | { status: 'ok'; data: T }
  | { status: 'error'; error: ApiError; data?: T }

/**
 * Loads identity-dependent data. A new identity or a new key aborts the previous
 * request, and any response that arrives for a superseded request is discarded.
 */
export function useResource<T>(load: (api: Api, signal: AbortSignal) => Promise<T>, key: string) {
  const { api } = useIdentity()
  const [state, setState] = useState<Resource<T>>({ status: 'loading' })
  const seq = useRef(0)
  const controller = useRef<AbortController | null>(null)
  const loadRef = useRef(load)
  useLayoutEffect(() => { loadRef.current = load })

  const run = useCallback((keepData: boolean) => {
    controller.current?.abort()
    const ctrl = new AbortController()
    controller.current = ctrl
    const mine = ++seq.current
    setState((prev) => ({ status: 'loading', data: keepData ? prev.data : undefined }))
    loadRef.current(api, ctrl.signal).then(
      (data) => { if (mine === seq.current) setState({ status: 'ok', data }) },
      (error: unknown) => {
        if (mine !== seq.current || isAbort(error)) return
        const apiError = error instanceof ApiError ? error : new ApiError('INTERNAL_ERROR', String(error), null)
        setState((prev) => ({ status: 'error', error: apiError, data: keepData ? prev.data : undefined }))
      },
    )
    return ctrl
  }, [api])

  useEffect(() => {
    const ctrl = run(false)
    return () => ctrl.abort()
  }, [run, key])

  const reload = useCallback(() => { run(true) }, [run])
  return [state, reload] as const
}
