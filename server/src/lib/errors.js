// An error whose message is safe to show to the person using the app.
// `fields` maps a form field name to what is wrong with it.
export class HttpError extends Error {
  constructor(status, message, { fields, code } = {}) {
    super(message)
    this.status = status
    this.fields = fields
    this.code = code
  }
}

export const badRequest = (message, fields) => new HttpError(400, message, { fields })
export const forbidden = (message = 'Your account cannot do this.') => new HttpError(403, message)
export const notFound = (message = 'We could not find that.') => new HttpError(404, message)
export const conflict = (message, fields) => new HttpError(409, message, { fields })
