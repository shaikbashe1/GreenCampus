export const locationView = (location) =>
  location?._id
    ? {
        id: String(location._id),
        block: location.block,
        floor: location.floor,
        name: location.name,
        label: [location.block, location.floor, location.name].filter(Boolean).join(', '),
        active: location.active !== false,
      }
    : null
