import { useSyncExternalStore } from 'react'
import { pending } from './pending'

export const usePending = () => useSyncExternalStore(pending.subscribe, pending.getSnapshot)
