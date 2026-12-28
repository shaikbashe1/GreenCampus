// Downloads the MongoDB binary used by "npm run dev" and "npm test" ahead of time.
import { MongoBinary } from 'mongodb-memory-server-core'
import { MONGO_BINARY } from '../server/src/db.js'

console.log('Downloading MongoDB if it is not here yet (about 630 MB)...')
console.log(`Ready: ${await MongoBinary.getPath(MONGO_BINARY)}`)
process.exit(0)
