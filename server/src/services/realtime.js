import { Server } from 'socket.io'
import { SESSION_COOKIE, userFromToken } from './session.js'

let io = null

const readCookie = (header = '', name) => {
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return decodeURIComponent(rest.join('='))
  }
  return null
}

export function attachRealtime(httpServer) {
  io = new Server(httpServer, { serveClient: false })
  io.use(async (socket, next) => {
    try {
      const user = await userFromToken(readCookie(socket.handshake.headers.cookie, SESSION_COOKIE))
      if (!user) return next(new Error('LOGIN_REQUIRED'))
      socket.data.userId = String(user._id)
      return next()
    } catch {
      return next(new Error('UNAVAILABLE'))
    }
  })
  io.on('connection', (socket) => socket.join(`user:${socket.data.userId}`))
  return io
}

// Messages carry no details. They only tell the browser to ask the API again, which checks permissions.
export function emitToUsers(userIds, event) {
  if (!io || userIds.length === 0) return
  io.to(userIds.map((id) => `user:${id}`)).emit(event)
}

// topic: "issues" (anything about an issue) or "people" (accounts, departments, locations).
export function emitChanged(topic) {
  io?.emit('changed', { topic })
}
