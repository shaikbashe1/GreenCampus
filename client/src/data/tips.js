// Sustainability suggestions. Each one is a specific thing to do on campus, with how to do it.
// To add a tip, copy an entry and give it a new id. `categories` is optional: it offers the tip after
// someone reports an issue of that category.
export const TOPICS = [
  {
    value: 'water',
    label: 'Water',
    intro: 'Most wasted water on a campus is a tap, a tank or a pipe that nobody owns. Start with these.',
  },
  {
    value: 'electricity',
    label: 'Electricity',
    intro: 'The easiest power to save is the power used by empty rooms.',
  },
  {
    value: 'waste',
    label: 'Waste',
    intro: 'Waste is simple to handle before it is mixed, and very hard to handle after.',
  },
  {
    value: 'pollution',
    label: 'Pollution',
    intro: 'Smoke, fumes, chemicals and noise travel. Stopping them at the source protects everyone nearby.',
  },
]

export const TIPS = [
  {
    id: 'water-last-drip',
    topic: 'water',
    sdg: 6,
    categories: ['water'],
    title: 'Close the tap, then look again',
    detail:
      'Wait two seconds after closing a washroom tap. If it still drips when it is fully closed, the washer inside is worn and turning it harder will not help. Report it with the floor and which tap it is, counting from the door.',
  },
  {
    id: 'water-meter-night',
    topic: 'water',
    sdg: 6,
    categories: ['water'],
    title: 'Read the meter when the building is empty',
    detail:
      'Photograph the water meter of a block on the evening before a holiday and again on the first morning back. If the reading moved while nobody was there, a hidden pipe or a cistern is leaking and is worth an inspection.',
  },
  {
    id: 'water-tank-float',
    topic: 'water',
    sdg: 6,
    categories: ['water'],
    title: 'Fit a float valve on tanks that overflow',
    detail:
      'An overflowing tank usually means someone has to remember to switch off the pump. A float valve or a level alarm does that job without fail. Note which tanks overflow and at what time, and report each tank separately.',
  },
  {
    id: 'water-ro-reject',
    topic: 'water',
    sdg: 6,
    title: 'Collect the reject water from purifiers',
    detail:
      'RO purifiers send part of the water straight to the drain. Lead that pipe into a covered drum marked "Not for drinking" and use it to mop corridors and flush toilets. Ask the lab assistant or hostel warden to place the drum.',
  },
  {
    id: 'water-garden-hours',
    topic: 'water',
    sdg: 6,
    categories: ['green'],
    title: 'Water the lawns early, and cover the soil',
    detail:
      'Water before 8 in the morning so the sun does not take it first. Spread dry leaves around plants and young trees to keep the soil damp for longer. Move any sprinkler that wets the path instead of the grass.',
  },
  {
    id: 'water-lab-tubs',
    topic: 'water',
    sdg: 6,
    title: 'Wash lab glassware in two tubs',
    detail:
      'Scrub in one tub, rinse in the second, and use the tap only for a short final rinse. Keep both tubs beside the sink so this is easier than leaving the tap running for the whole wash.',
  },
  {
    id: 'electricity-last-out',
    topic: 'electricity',
    sdg: 7,
    categories: ['electricity'],
    title: 'Give the last class a switch-off list',
    detail:
      'Tape a short list beside the door: lights, fans, projector, air conditioner. The class representative checks it after the last period. If the switches are hard to reach or do not work, report that, because the list will fail there.',
  },
  {
    id: 'electricity-label-switches',
    topic: 'electricity',
    sdg: 7,
    categories: ['electricity'],
    title: 'Label every switch',
    detail:
      'On an unlabelled board people press everything until the right light comes on, and the rest stays on. Mark each switch with what it controls, using printed tape. Two people can finish a floor in one afternoon.',
  },
  {
    id: 'electricity-ac-setting',
    topic: 'electricity',
    sdg: 7,
    categories: ['electricity'],
    title: 'Agree on one air conditioner setting',
    detail:
      'Set seminar halls and labs between 24 and 26 °C with the doors shut and a ceiling fan on low. Write the agreed setting beside the remote. Report doors that do not close and filters that look grey, because both make the machine work harder.',
  },
  {
    id: 'electricity-lab-shutdown',
    topic: 'electricity',
    sdg: 7,
    title: 'Shut lab computers down, not only the screens',
    detail:
      'Set every lab machine to sleep after 15 minutes without use, and schedule a shutdown at closing time. The lab assistant can apply both settings to a whole room at once.',
  },
  {
    id: 'electricity-daylight-rows',
    topic: 'electricity',
    sdg: 7,
    title: 'Fill the window rows first',
    detail:
      'For a small class, sit near the windows and light only the rows in use. If one switch controls the whole ceiling, suggest splitting it by row the next time the room is rewired.',
  },
  {
    id: 'electricity-morning-walk',
    topic: 'electricity',
    sdg: 7,
    title: 'Look for lamps that are on in daylight',
    detail:
      'Walk one corridor and one outdoor path at about 10 in the morning. Any lamp still on needs a timer or a light sensor. Report it with the block and floor so the electrician can find the circuit.',
  },
  {
    id: 'waste-two-bins',
    topic: 'waste',
    sdg: 12,
    categories: ['waste'],
    title: 'Put two bins together, never one alone',
    detail:
      'Place a wet bin and a dry bin side by side wherever people eat, with a photo of what goes in each. When there is only one bin, everything lands in it and none of it can be recycled.',
  },
  {
    id: 'waste-bin-timing',
    topic: 'waste',
    sdg: 12,
    categories: ['waste'],
    title: 'Move the bin round, not only the bin',
    detail:
      'If a bin overflows at the same time every day, it is emptied at the wrong hour. Note the time in your report. Emptying canteen bins straight after lunch often solves what a second bin would not.',
  },
  {
    id: 'waste-canteen-cups',
    topic: 'waste',
    sdg: 12,
    title: 'Ask for a steel cup when you stay',
    detail:
      'Ask the canteen to serve tea in steel or glass for anyone who drinks it there, and to keep paper cups behind the counter for takeaway. Carry your own bottle and lunch box for the rest.',
  },
  {
    id: 'waste-leaf-compost',
    topic: 'waste',
    sdg: 12,
    categories: ['waste', 'green'],
    title: 'Compost leaves and kitchen peels together',
    detail:
      'Layer vegetable peels with dry leaves in a covered pit behind the kitchen, turn the heap every week, and keep it as damp as a squeezed cloth. The compost goes back to the campus flower beds.',
  },
  {
    id: 'waste-print-twice',
    topic: 'waste',
    sdg: 12,
    title: 'Make two-sided printing the default',
    detail:
      'Change the setting once on each department printer and everyone follows it. Keep a tray for sheets used on one side, for rough work. For assignments, ask whether a PDF is enough.',
  },
  {
    id: 'waste-e-waste-box',
    topic: 'waste',
    sdg: 12,
    title: 'Keep one e-waste box in each department',
    detail:
      'Batteries, cables and broken keyboards must never go in a normal bin. Collect them in one labelled box per department and hand everything to an authorised recycler together, once a semester.',
  },
  {
    id: 'pollution-no-burning',
    topic: 'pollution',
    sdg: 13,
    categories: ['other'],
    title: 'Never burn leaves or rubbish',
    detail:
      'Smoke from one small fire reaches every classroom downwind. Report burning at once with the exact spot, and ask for the leaves to go to the compost pit instead.',
  },
  {
    id: 'pollution-engine-off',
    topic: 'pollution',
    sdg: 13,
    categories: ['other'],
    title: 'Switch the engine off while you wait',
    detail:
      'Buses and bikes often idle at the gate. Ask drivers to switch off for any wait longer than a minute, and mark a waiting bay away from classroom and hostel windows.',
  },
  {
    id: 'pollution-share-ride',
    topic: 'pollution',
    sdg: 13,
    title: 'Share the ride on your route',
    detail:
      'Start one group for each road into campus, so people who live near each other can travel together. Ask for the parking places nearest the entrance to be kept for shared vehicles.',
  },
  {
    id: 'pollution-generator-smoke',
    topic: 'pollution',
    sdg: 13,
    categories: ['other'],
    title: 'Note the time when the generator smokes',
    detail:
      'Dark smoke that does not clear after starting points to a blocked filter or an overdue service. Report the time and how long it lasted, so maintenance can match it with the generator log.',
  },
  {
    id: 'pollution-native-trees',
    topic: 'pollution',
    sdg: 11,
    categories: ['green'],
    title: 'Plant local trees, and name who waters them',
    detail:
      'Neem, pongamia and jamun handle the heat and need little care once settled. Plant at the start of the monsoon, along the parking area and the road side. Put one class in charge of each row for the first year, because that is when saplings die.',
  },
  {
    id: 'pollution-lab-chemicals',
    topic: 'pollution',
    sdg: 6,
    title: 'Keep chemicals out of the sink',
    detail:
      'Pour used acids and solvents into labelled containers, one for each type, and hand them to the lab in charge. What goes down a sink can reach the soil and the groundwater under the campus.',
  },
]

const FALLBACK = 'other'

// One tip that suits what was just reported. It changes from day to day, so regular reporters see new ones.
export function tipForCategory(category) {
  const matching = TIPS.filter((tip) => tip.categories?.includes(category))
  const pool = matching.length ? matching : TIPS.filter((tip) => tip.categories?.includes(FALLBACK))
  const day = Math.floor(Date.now() / 86_400_000)
  return pool[day % pool.length]
}
