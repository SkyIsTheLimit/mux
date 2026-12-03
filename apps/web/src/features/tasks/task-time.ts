import { useEffect, useState } from 'react'

const relativeTime = new Intl.RelativeTimeFormat('en', { numeric: 'always' })

export function useTaskNow() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export function formatUpdatedAt(updatedAt: number, now: number) {
  const seconds = Math.max(0, Math.floor((now - updatedAt) / 1000))
  if (seconds === 0) return 'just now'
  if (seconds < 60) return relativeTime.format(-seconds, 'second')
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return relativeTime.format(-minutes, 'minute')
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return relativeTime.format(-hours, 'hour')
  const days = Math.floor(hours / 24)
  if (days < 30) return relativeTime.format(-days, 'day')
  const months = Math.floor(days / 30)
  if (days < 365) return relativeTime.format(-months, 'month')
  return relativeTime.format(-Math.floor(days / 365), 'year')
}
