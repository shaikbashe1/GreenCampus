// Groups places by "block" or "floor", keeping the order they arrive in. Returns [[name, places], ...].
export function groupPlaces(places, key) {
  const groups = new Map()
  for (const place of places) {
    if (!groups.has(place[key])) groups.set(place[key], [])
    groups.get(place[key]).push(place)
  }
  return [...groups]
}
