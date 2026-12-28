// Everything the seed script puts in the database. Edit names, places and issues here.
// Block names must match client/src/config/campusMap.js, which decides where each tile sits on the map.

const G = 'Ground floor'
const F1 = '1st floor'
const F2 = '2nd floor'
const OUT = 'Outside'

export const DEPARTMENTS = [
  {
    code: 'CSE',
    name: 'Computer Science and Engineering',
    blocks: { 'CSE Block': [[G, 'Seminar hall'], [G, 'Washroom'], [F1, 'Lab 1'], [F1, 'Corridor'], [F2, 'Lab 2'], [F2, 'Staff room']] },
  },
  {
    code: 'IT',
    name: 'Information Technology',
    blocks: { 'IT Block': [[G, 'Entrance lobby'], [F1, 'Lab 1'], [F1, 'Staff room'], [F2, 'Lab 2'], [F2, 'Washroom'], [F2, 'Corridor']] },
  },
  {
    code: 'ECE',
    name: 'Electronics and Communication Engineering',
    blocks: { 'ECE Block': [[G, 'Electronics lab'], [F1, 'Classroom 101'], [F1, 'Washroom'], [F2, 'Seminar hall']] },
  },
  {
    code: 'EEE',
    name: 'Electrical and Electronics Engineering',
    blocks: { 'EEE Block': [[G, 'Machines lab'], [G, 'Corridor'], [F1, 'Classroom 104'], [F2, 'Staff room']] },
  },
  {
    code: 'MECH',
    name: 'Mechanical Engineering',
    blocks: { 'Mechanical Block': [[G, 'Workshop'], [G, 'Washroom'], [F1, 'CAD lab'], [F1, 'Corridor']] },
  },
  {
    code: 'CIVIL',
    name: 'Civil Engineering',
    blocks: { 'Civil Block': [[G, 'Materials lab'], [G, 'Garden strip'], [F1, 'Drawing hall'], [F2, 'Washroom']] },
  },
  {
    code: 'COMMON',
    name: 'Common areas',
    isCommonArea: true,
    blocks: {
      Library: [[G, 'Reading hall'], [G, 'Drinking water point'], [F1, 'Reference section']],
      Canteen: [[G, 'Dining hall'], [G, 'Wash area'], [OUT, 'Bin area']],
      'Boys hostel': [[G, 'Mess'], [F1, 'Washroom'], [OUT, 'Courtyard']],
      'Girls hostel': [[G, 'Mess'], [F1, 'Washroom'], [OUT, 'Courtyard']],
      Grounds: [[OUT, 'Main lawn'], [OUT, 'Main gate garden'], [OUT, 'Cricket ground']],
      Parking: [[OUT, 'Two-wheeler stand'], [OUT, 'Staff parking']],
    },
  },
]

// The demo logins. `emailKey` picks the address from config.seed, which comes from .env.
// Every name and number here is made up.
export const DEMO_PEOPLE = [
  { key: 'padma', name: 'Dr. Padma Iyer', role: 'hod', department: 'CSE', emailKey: 'cseHodEmail', regNo: 'DEMO-HOD-CSE', mobile: '9000000001' },
  { key: 'suresh', name: 'Dr. Suresh Varma', role: 'hod', department: 'IT', emailKey: 'itHodEmail', regNo: 'DEMO-HOD-IT', mobile: '9000000002' },
  { key: 'meera', name: 'Dr. Meera Nair', role: 'faculty', department: 'IT', emailKey: 'facultyEmail', regNo: 'DEMO-FAC-01', mobile: '9000000003' },
  { key: 'ananya', name: 'Ananya Rao', role: 'student', department: 'CSE', emailKey: 'studentEmail', rollNo: '22DEMO0501', mobile: '9000000004' },
  { key: 'kiran', name: 'Kiran Babu', role: 'student', department: 'CSE', emailKey: 'pendingEmail', rollNo: '24DEMO0517', mobile: '9000000005', pending: true },
  { key: 'rohan', name: 'Rohan Shetty', role: 'student', department: 'IT', emailKey: 'student2Email', rollNo: '22DEMO1202', mobile: '9000000006' },
]

// Extra approved people, marked "Sample", so the rankings and Me too counts are not empty.
export const SAMPLE_PEOPLE = [
  { key: 'joseph', name: 'Dr. Joseph Mathew', role: 'faculty', department: 'CSE', email: 'joseph.sample@example.com', regNo: 'SAMPLE-FAC-02', mobile: '9000000011' },
  { key: 'kavita', name: 'Dr. Kavita Rane', role: 'faculty', department: 'ECE', email: 'kavita.sample@example.com', regNo: 'SAMPLE-FAC-03', mobile: '9000000012' },
  { key: 'divya', name: 'Divya Teja', role: 'student', department: 'IT', email: 'divya.sample@example.com', rollNo: '22SAMPLE1201', mobile: '9000000013' },
  { key: 'harish', name: 'Harish Pillai', role: 'student', department: 'CSE', email: 'harish.sample@example.com', rollNo: '22SAMPLE0502', mobile: '9000000014' },
  { key: 'nikhil', name: 'Nikhil Barve', role: 'student', department: 'IT', email: 'nikhil.sample@example.com', rollNo: '23SAMPLE1207', mobile: '9000000015' },
  { key: 'farhan', name: 'Farhan Qureshi', role: 'student', department: 'ECE', email: 'farhan.sample@example.com', rollNo: '22SAMPLE0403', mobile: '9000000016' },
  { key: 'sneha', name: 'Sneha Kapadia', role: 'student', department: 'EEE', email: 'sneha.sample@example.com', rollNo: '23SAMPLE0204', mobile: '9000000017' },
  { key: 'arjun', name: 'Arjun Deshpande', role: 'student', department: 'MECH', email: 'arjun.sample@example.com', rollNo: '22SAMPLE0305', mobile: '9000000018' },
  { key: 'tara', name: 'Tara Fernandes', role: 'student', department: 'CIVIL', email: 'tara.sample@example.com', rollNo: '23SAMPLE0106', mobile: '9000000019' },
]

// Times are either [days ago, 'HH:MM' campus time] or a number of hours ago.
// supporters are students and verifiers are faculty. Nobody backs their own report.
// `started` makes an issue In Progress and `fixed` makes it Resolved.
export const ISSUES = [
  {
    by: 'harish', place: ['CSE Block', G, 'Washroom'], spot: 'Second cubicle', category: 'water', severity: 'medium',
    text: 'The flush tank in the second cubicle keeps filling and spills onto the floor all day.',
    reported: [29, '10:20'], started: [29, '15:10'], fixed: [28, '16:30'],
    remark: 'Float valve replaced and the floor drain cleared.',
    supporters: ['ananya', 'sneha'], verifiers: ['joseph'], rating: [5, 'The floor has stayed dry since the repair.'],
  },
  {
    by: 'divya', place: ['IT Block', F2, 'Washroom'], spot: 'Tap nearest the door', category: 'water', severity: 'high',
    text: 'Tap in the washroom near Lab 2 keeps running even when closed. A bucket fills in about five minutes.',
    reported: [28, '09:45'], started: [28, '11:30'], fixed: [27, '09:20'],
    remark: 'Worn washer replaced. The tap now closes fully.',
    supporters: ['nikhil', 'ananya', 'harish'], verifiers: ['meera'], rating: [4, 'Works well now.'],
  },
  {
    by: 'farhan', place: ['ECE Block', F1, 'Classroom 101'], category: 'electricity', severity: 'medium',
    text: 'Four fans and all the lights stay on through the lunch break with nobody in the room.',
    reported: [27, '13:15'], started: [26, '10:00'], fixed: [25, '12:30'],
    remark: 'Switch labels fixed near the door, and the class representative now checks the room before lunch.',
    supporters: ['sneha'], rating: [4, 'Mostly switched off now.'],
  },
  {
    by: 'divya', place: ['Canteen', OUT, 'Bin area'], category: 'waste', severity: 'high',
    text: 'Food waste and plastic plates go into one bin, and it overflows by noon. Dogs pull the waste across the path.',
    reported: [26, '12:50'], started: [26, '14:30'], fixed: [25, '11:15'],
    remark: 'Two more bins placed, one for food waste only. Pickup now happens at 11 am and 3 pm.',
    supporters: ['harish', 'sneha', 'arjun', 'tara', 'nikhil'], verifiers: ['kavita'], rating: [5, 'Much cleaner at lunch.'],
  },
  {
    by: 'sneha', place: ['EEE Block', G, 'Machines lab'], spot: 'Beside the drain', category: 'other', severity: 'medium',
    text: 'Used transformer oil is stored in an open can right beside the drain.',
    reported: [25, '11:05'], started: [24, '10:10'], fixed: [23, '15:45'],
    remark: 'Oil sealed in a marked drum and handed to the authorised collector.',
    verifiers: ['kavita'], rating: [5, 'Good to see it handled safely.'],
  },
  {
    by: 'divya', place: ['IT Block', F1, 'Lab 1'], category: 'electricity', severity: 'medium',
    text: 'The air conditioner is set to 18 degrees and is left running overnight.',
    reported: [24, '09:10'], started: [24, '15:20'], fixed: [22, '11:00'],
    remark: 'Timer fitted. The unit switches off at 6 pm and holds 25 degrees.',
    supporters: ['nikhil'], verifiers: ['meera'], rating: [5, 'The timer is a good fix.'],
  },
  {
    by: 'nikhil', place: ['IT Block', F2, 'Corridor'], category: 'electricity', severity: 'low',
    text: 'Corridor lights stay on all day although the windows give enough light.',
    reported: [22, '12:30'], started: [20, '10:30'], fixed: [17, '16:00'],
    remark: 'Daylight sensor fitted on the corridor circuit.',
    supporters: ['divya'], rating: [4],
  },
  {
    by: 'harish', place: ['CSE Block', F1, 'Lab 1'], category: 'electricity', severity: 'medium',
    text: 'About thirty desktop computers stay on from Friday evening to Monday morning.',
    reported: [21, '17:40'], started: [20, '10:15'], fixed: [19, '12:00'],
    remark: 'Automatic shutdown set for 7 pm every day.',
    supporters: ['ananya'], verifiers: ['joseph'], rating: [4, 'All off when I checked on Saturday.'],
  },
  {
    by: 'tara', place: ['Grounds', OUT, 'Main gate garden'], category: 'green', severity: 'low',
    text: 'The new saplings near the main gate have not been watered for a week and the leaves are turning brown.',
    reported: [20, '08:50'], started: [19, '11:00'], fixed: [15, '10:30'],
    remark: 'Drip line repaired, and a weekday watering rota is in place.',
    supporters: ['ananya', 'arjun'], rating: [5, 'They have new leaves already.'],
  },
  {
    by: 'divya', place: ['CSE Block', G, 'Seminar hall'], category: 'electricity', severity: 'high',
    text: 'Stage lights and both air conditioners were left on after the evening event.',
    reported: [18, '18:10'], started: [17, '09:05'], fixed: [17, '12:40'],
    remark: 'Switched off. The hall key is now returned only after a switch check.',
    supporters: ['harish'], rating: [3, 'Fixed, but please check after weekend events too.'],
  },
  {
    by: 'farhan', place: ['ECE Block', F1, 'Washroom'], spot: 'Under the wash basin', category: 'water', severity: 'high',
    text: 'The pipe under the wash basin drips into a bucket that fills every few hours.',
    reported: [17, '10:00'], started: [16, '14:00'], fixed: [14, '15:30'],
    remark: 'Cracked trap pipe replaced.',
    supporters: ['sneha', 'tara'], verifiers: ['kavita'], rating: [3, 'Fixed, but it took more than four days.'],
  },
  {
    by: 'ananya', place: ['CSE Block', F2, 'Lab 2'], spot: 'Next to the printer', category: 'waste', severity: 'medium',
    text: 'Printer cartridges and old cables are thrown into the paper bin.',
    reported: [16, '14:25'], started: [15, '10:40'], fixed: [14, '11:20'],
    remark: 'E-waste box placed beside the printer, and the old cartridges went to the e-waste store.',
    supporters: ['harish'], rating: [5, 'The e-waste box is a good idea.'],
  },
  {
    by: 'divya', place: ['IT Block', G, 'Entrance lobby'], category: 'waste', severity: 'medium',
    text: 'Paper cups from the coffee machine are left on the steps because there is no bin nearby.',
    reported: [15, '11:30'], started: [15, '15:00'], fixed: [14, '12:10'],
    remark: 'Bin placed beside the coffee machine.',
    reopened: { at: [13, '13:20'], reason: 'The new bin was full again by the next afternoon.', fixed: [12, '15:50'], remark: 'Larger bin placed and added to the evening pickup.' },
    supporters: ['nikhil', 'ananya'], rating: [4, 'The bigger bin solved it.'],
  },
  {
    by: 'harish', place: ['CSE Block', F2, 'Staff room'], category: 'electricity', severity: 'low',
    text: 'The water heater in the pantry corner stays on through the night.',
    reported: [14, '16:45'], started: [13, '10:00'], fixed: [10, '11:30'],
    remark: 'Timer plug fitted. It is on from 9 am to 5 pm only.',
    rating: [4],
  },
  {
    by: 'meera', place: ['IT Block', F2, 'Lab 2'], spot: 'Back wall', category: 'other', severity: 'high',
    text: 'The old UPS gives off a burning smell when the lab is full.',
    reported: [13, '10:35'], started: [13, '11:20'], fixed: [12, '10:00'],
    remark: 'UPS battery replaced and the old one sent for recycling.',
    supporters: ['nikhil', 'divya'], rating: [5, 'Quick and safe.'],
  },
  {
    by: 'divya', place: ['CSE Block', G, 'Washroom'], category: 'water', severity: 'medium',
    text: 'The push tap does not spring back, so the water runs until someone pulls it up.',
    reported: [12, '13:05'], started: [11, '09:50'], fixed: [10, '14:15'],
    remark: 'Push tap replaced.',
    supporters: ['harish'], verifiers: ['joseph'], rating: [5],
  },
  {
    by: 'arjun', place: ['Mechanical Block', G, 'Workshop'], category: 'waste', severity: 'medium',
    text: 'Metal shavings and oily cloth go into the same bin as paper.',
    reported: [10, '11:45'], started: [8, '10:20'],
    note: 'Separate scrap bin ordered. It should arrive this week.',
    supporters: ['tara'],
  },
  {
    by: 'tara', place: ['Girls hostel', F1, 'Washroom'], category: 'water', severity: 'medium',
    text: 'The shower valve in the last cubicle does not close, and water runs through the night.',
    reported: [9, '07:50'], started: [9, '11:00'], fixed: [7, '12:30'],
    remark: 'Shower valve replaced and the other cubicles checked.',
    supporters: ['sneha', 'divya'], rating: [4, 'No more running water at night.'],
  },
  {
    by: 'sneha', place: ['EEE Block', F1, 'Classroom 104'], category: 'electricity', severity: 'low',
    text: 'Two ceiling fans have no regulator, so they always run at full speed.',
    reported: [8, '12:10'], supporters: ['farhan'],
  },
  {
    by: 'farhan', place: ['ECE Block', G, 'Electronics lab'], category: 'other', severity: 'low',
    text: 'Solder fumes stay in the room because the exhaust fan does not work.',
    reported: [5, '15:30'], started: [3, '10:45'],
    supporters: ['sneha', 'nikhil'], verifiers: ['kavita'],
  },
  {
    by: 'nikhil', place: ['IT Block', F2, 'Washroom'], spot: 'Below the middle basin', category: 'water', severity: 'medium',
    text: 'The wash basin pipe leaks onto the floor, and the entrance is slippery by noon.',
    reported: [5, '10:15'], started: [4, '11:30'],
    note: 'Plumber visited. A new trap pipe is needed and has been ordered.',
    supporters: ['divya', 'ananya', 'harish'], verifiers: ['meera'],
  },
  {
    by: 'ananya', place: ['CSE Block', F1, 'Corridor'], spot: 'In front of Lab 1', category: 'water', severity: 'medium',
    text: 'The drinking water cooler drips all day, and a puddle forms in front of the lab door.',
    reported: [4, '14:00'], started: [3, '10:00'], fixed: [1, '13:10'],
    remark: 'Drain pipe refitted and the drip tray replaced.',
    supporters: ['harish', 'sneha'], verifiers: ['joseph'],
  },
  {
    by: 'harish', place: ['CSE Block', F1, 'Lab 1'], category: 'electricity', severity: 'medium',
    text: 'The projector is left on after the last class and is still hot in the morning.',
    reported: [2, '17:50'], started: [1, '10:20'], supporters: ['divya'],
  },
  {
    by: 'divya', place: ['IT Block', F2, 'Washroom'], spot: 'First cubicle', category: 'water', severity: 'high',
    text: 'The flush valve is stuck open, and the overhead tank runs dry by afternoon.',
    reported: [2, '09:20'], supporters: ['nikhil', 'ananya', 'harish', 'tara'], verifiers: ['meera'],
  },
  {
    by: 'arjun', place: ['Canteen', G, 'Wash area'], category: 'water', severity: 'medium',
    text: 'Two hand-wash taps do not close fully during the lunch rush.',
    reported: [2, '13:00'], supporters: ['harish', 'sneha', 'farhan', 'divya'], verifiers: ['joseph'],
  },
  {
    by: 'tara', place: ['Civil Block', G, 'Garden strip'], category: 'green', severity: 'medium',
    text: 'The rain pipe empties into the flower bed and has washed the soil away from the roots.',
    reported: [1, '16:20'],
  },
  {
    by: 'sneha', place: ['Library', G, 'Reading hall'], category: 'electricity', severity: 'low',
    text: 'Reading lamps at empty tables stay on all afternoon.',
    reported: [1, '15:00'], supporters: ['ananya'],
  },
  {
    by: 'joseph', place: ['CSE Block', F2, 'Lab 2'], spot: 'Window side', category: 'electricity', severity: 'medium',
    text: 'Both air conditioners run with a window open because the latch is broken.',
    reported: 26, started: 20, supporters: ['harish'],
  },
  {
    by: 'harish', place: ['CSE Block', F1, 'Lab 1'], spot: 'Switchboard near the door', category: 'electricity', severity: 'high',
    text: 'The switchboard near the door gets hot and trips the lab supply, so every computer restarts.',
    reported: 15, supporters: ['ananya', 'sneha', 'divya'], verifiers: ['joseph'],
  },
  {
    by: 'nikhil', place: ['IT Block', F1, 'Lab 1'], spot: 'Behind the server rack', category: 'waste', severity: 'low',
    text: 'Empty ink bottles and packing foam are piled up behind the server rack.',
    reported: 11,
  },
  {
    by: 'ananya', place: ['IT Block', G, 'Entrance lobby'], category: 'green', severity: 'low',
    text: 'The potted plants at the entrance are drying out, and the soil has cracked.',
    reported: 7, supporters: ['nikhil'],
  },
  {
    by: 'divya', place: ['Parking', OUT, 'Two-wheeler stand'], spot: 'Behind the shed', category: 'other', severity: 'high',
    text: 'Old plastic sheets and dry leaves are being burnt behind the two-wheeler stand.',
    reported: 4, supporters: ['arjun', 'harish'],
  },
]
