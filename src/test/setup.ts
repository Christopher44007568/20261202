import 'fake-indexeddb/auto'
import { afterEach, beforeEach } from 'vitest'
import { resetDatabaseForTest } from '@/db/database'

beforeEach(() => {
  resetDatabaseForTest()
  sessionStorage.clear()
  localStorage.clear()
})

afterEach(() => {
  sessionStorage.clear()
})
