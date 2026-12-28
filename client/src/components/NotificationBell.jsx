import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell } from 'lucide-react'
import { useNavigate } from 'react-router'
import { api } from '../lib/api.js'
import { timeAgo } from '../lib/format.js'
import { Popover } from './Popover.jsx'
import { ErrorState, IconButton, SkeletonList } from './ui/index.js'

export const useNotifications = (enabled = true) =>
  useQuery({
    queryKey: ['notifications'],
    queryFn: () => api('/notifications'),
    enabled,
    // Live updates normally arrive over the socket. This covers a dropped connection.
    refetchInterval: 60_000,
  })

export function NotificationBell() {
  const { data, error, isPending, refetch } = useNotifications()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const markRead = useMutation({
    mutationFn: (ids) => api('/notifications/read', { method: 'POST', body: ids ? { ids } : {} }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })
  const unread = data?.unread ?? 0

  return (
    <Popover
      className="fixed inset-x-2 top-16 max-h-[70dvh] overflow-y-auto sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96"
      trigger={(props) => (
        <IconButton
          icon={Bell}
          label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
          className="hover:bg-canopy-raised"
          {...props}
        />
      )}
    >
      {(close) => (
        <>
          <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2">
            <h2 className="text-lg">Notifications</h2>
            {unread ? (
              <button
                type="button"
                onClick={() => markRead.mutate()}
                className="min-h-11 rounded-lg px-2 font-semibold text-brand hover:bg-leaf-tint"
              >
                Mark all as read
              </button>
            ) : (
              <span className="inline-flex min-h-11 items-center" />
            )}
          </div>
          {isPending ? (
            <div className="p-4">
              <SkeletonList rows={3} className="h-12" label="Loading notifications" />
            </div>
          ) : error ? (
            <div className="p-4">
              <ErrorState error={error} onRetry={refetch} />
            </div>
          ) : data.items.length === 0 ? (
            <p className="px-4 py-6 text-muted">Nothing yet. Updates about your reports and approvals will show here.</p>
          ) : (
            <ul>
              {data.items.map((item) => (
                <li key={item.id} className="border-b border-line last:border-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (!item.readAt) markRead.mutate([item.id])
                      close()
                      navigate(item.link)
                    }}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-sunken"
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-2 size-2 shrink-0 rounded-full ${item.readAt ? 'bg-transparent' : 'bg-leaf'}`}
                    />
                    <span>
                      {item.readAt ? null : <span className="sr-only">Unread. </span>}
                      <span className={`block ${item.readAt ? '' : 'font-semibold'}`}>{item.text}</span>
                      <span className="text-sm text-muted">{timeAgo(item.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Popover>
  )
}

// The count sits outside the button so the bell keeps one clear accessible name.
export function BellWithCount() {
  const { data } = useNotifications()
  const unread = data?.unread ?? 0
  return (
    <div className="relative">
      <NotificationBell />
      {unread ? (
        <span
          aria-hidden="true"
          className="tabular pointer-events-none absolute top-0.5 right-0 min-w-5 rounded-full bg-surface px-1 text-center text-sm leading-5 font-bold text-brand"
        >
          {unread > 99 ? '99+' : unread}
        </span>
      ) : null}
    </div>
  )
}
