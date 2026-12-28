import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { io } from 'socket.io-client'
import { useAuth } from './auth.jsx'

const TOPICS = {
  issues: ['issues', 'issue', 'dashboard', 'leaderboard', 'insights', 'map', 'notifications'],
  people: ['me', 'approvals', 'admin', 'locations', 'options', 'map', 'notifications'],
}

// Keeps every open screen current. Messages only say what changed; the data is fetched again from the API.
export function useRealtime() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const userId = user?.id

  useEffect(() => {
    if (!userId) return undefined
    const socket = io({ transports: ['websocket', 'polling'] })
    const refresh = (keys) => keys.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }))
    socket.on('changed', ({ topic }) => refresh(TOPICS[topic] ?? []))
    socket.on('notification', () => refresh(['notifications']))
    return () => socket.disconnect()
  }, [userId, queryClient])
}
