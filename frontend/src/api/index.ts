import { createFixtureApi } from './fixtures'
import { createHttpApi } from './http'
import type { Api, UserId } from './types'

export const USE_FIXTURES = import.meta.env.VITE_USE_FIXTURES === 'true'
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api'

export function apiFor(userId: UserId): Api {
  return USE_FIXTURES ? createFixtureApi(userId) : createHttpApi(API_BASE_URL, userId)
}
