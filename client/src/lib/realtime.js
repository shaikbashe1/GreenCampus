import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { io } from 'socket.io-client'
import { useAuth } from './auth.jsx'

const TOPICS = {
  issues: ['issues', 'issue', 'dashboard', 'leaderboard', 'insights', 'map', 'notifications'],
  people: ['me', 'approvals', 'admin', 'locations', 'options', 'map', 'notifications'],
}

// Keeps every open screen current. Messages only say what changed; the data is fetched again from the API.
// A serverless host cannot hold a socket open, so the screens ask again on a timer instead.
const ALL = [...new Set([...TOPICS.issues, ...TOPICS.people])]
const POLL_EVERY = 20_000
const liveUpdatesOff = import.meta.env.VITE_REALTIME === 'off'

export function useRealtime() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const userId = user?.id

  useEffect(() => {
    if (!userId) return undefined
    const refresh = (keys) => keys.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }))
    let live = false
    let socket = null

    if (!liveUpdatesOff) {
      // Gives up quickly where sockets cannot work, rather than retrying for ever in the background.
      socket = io({ transports: ['websocket', 'polling'], reconnectionAttempts: 3, timeout: 5000 })
      socket.on('connect', () => {
        live = true
      })
      socket.on('disconnect', () => {
        live = false
      })
      socket.on('changed', ({ topic }) => refresh(TOPICS[topic] ?? []))
      socket.on('notification', () => refresh(['notifications']))
    }

    // Only while nothing is live, and never while the tab is hidden.
    const timer = setInterval(() => {
      if (!live && document.visibilityState === 'visible') refresh(ALL)
    }, POLL_EVERY)

    return () => {
      clearInterval(timer)
      socket?.disconnect()
    }
  }, [userId, queryClient])
}
