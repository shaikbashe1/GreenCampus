import jwt from 'jsonwebtoken'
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
      const token = readCookie(socket.handshake.headers.cookie, SESSION_COOKIE)
      const user = await userFromToken(token)
      if (!user) return next(new Error('LOGIN_REQUIRED'))
      Object.assign(socket.data, { token, userId: String(user._id) })
      return next()
    } catch {
      return next(new Error('UNAVAILABLE'))
    }
  })
  io.on('connection', async (socket) => {
    socket.join(`user:${socket.data.userId}`)
    // The session may have ended between the check above and joining, so look once more.
    if (!(await userFromToken(socket.data.token).catch(() => null))) return socket.conn.close()
    // A login that runs out, such as the campus admin's 8 hours, also ends its live connection.
    const expiresIn = jwt.decode(socket.data.token).exp * 1000 - Date.now()
    const timer = setTimeout(() => socket.conn.close(), expiresIn)
    timer.unref()
    socket.on('disconnect', () => clearTimeout(timer))
  })
  return io
}

// Call whenever sessions end. It closes the connection itself, so a browser with a valid login
// reconnects on its own, and one whose session has ended is refused.
export function disconnectUser(userId) {
  for (const id of [...(io?.sockets.adapter.rooms.get(`user:${userId}`) ?? [])]) {
    io.sockets.sockets.get(id)?.conn.close()
  }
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
