// The user guide. Pictures are in client/public/guide/, taken from made-up demo data.
const step = (image, title, en, te) => ({ image, title, en, te })

export const GUIDES = [
  {
    id: 'student',
    title: 'Student',
    steps: [
      step('signup-1', 'Start sign up', 'On the first page, press Sign up.', 'మొదటి page లో Sign up నొక్కండి.'),
      step('signup-2', 'Choose Student', 'Choose Student.', 'Student ఎంచుకోండి.'),
      step('signup-3', 'Fill your details', 'Enter your name, email, mobile, roll number, department and password. Press Continue, then upload your college ID card.', 'పేరు, email, mobile, roll number, department, password నింపి Continue నొక్కండి. తర్వాత college ID card upload చేయండి.'),
      step('login', 'Log in', 'After your HOD approves you, log in with your email and password.', 'HOD approve చేశాక email, password తో login అవ్వండి.'),
      step('student-home', 'Report an issue', 'On your home page, press Report an issue.', 'Home page లో Report an issue నొక్కండి.'),
      step('student-report', 'Add a photo', 'Add a photo of the problem, then choose the place, category and severity, and send the report.', 'సమస్య photo పెట్టి, place, category, severity ఎంచుకుని report పంపండి.'),
      step('student-mine', 'Follow your report', 'My reports shows the status of everything you reported.', 'My reports లో మీ reports status కనిపిస్తుంది.'),
      step('student-check', 'Check the fix', 'When it is resolved, press Yes, it is fixed and give stars. If it is still broken, say so.', 'Resolve అయ్యాక, బాగుంటే Yes, it is fixed నొక్కి stars ఇవ్వండి. ఇంకా పాడయ్యే ఉంటే చెప్పండి.'),
    ],
  },
  {
    id: 'faculty',
    title: 'Faculty',
    steps: [
      step('faculty-signup', 'Sign up as faculty', 'Choose Faculty, fill in your registration number and details, then add your photo and ID card.', 'Faculty ఎంచుకుని registration number, వివరాలు నింపి, photo మరియు ID card పెట్టండి.'),
      step('login', 'Log in', 'After approval, log in with your email and password.', 'Approve అయ్యాక login అవ్వండి.'),
      step('faculty-home', 'Verify issues', 'Press Verify on a problem you have seen. A verified issue moves up the list.', 'మీరు చూసిన సమస్యపై Verify నొక్కండి. అది list లో పైకి వెళ్తుంది.'),
    ],
  },
  {
    id: 'hod',
    title: 'HOD',
    steps: [
      step('hod-students', 'Approve sign-ups', 'Under Approvals, compare the ID card with the details, then press Approve.', 'Approvals లో ID card, వివరాలు చూసి Approve నొక్కండి.'),
      step('hod-queue', 'Open the queue', 'The queue lists your department’s issues, most urgent first. Press one to open it.', 'Queue లో మీ department issues, ముఖ్యమైనవి పైన ఉంటాయి. ఒకటి నొక్కండి.'),
      step('hod-forward', 'Forward to a worker', 'Press Forward to a worker.', 'Forward to a worker నొక్కండి.'),
      step('hod-pick', 'Choose who goes', 'Pick a free plumber, electrician or cleaner, add instructions and press Send task.', 'ఖాళీగా ఉన్న worker ని ఎంచుకుని Send task నొక్కండి.'),
      step('hod-approve', 'Approve the work', 'When the worker sends photos, check them and press Approve work. The student is told.', 'Worker photos పంపాక చూసి Approve work నొక్కండి. Student కి notification వెళ్తుంది.'),
    ],
  },
  {
    id: 'worker',
    title: 'Worker',
    steps: [
      step('worker-accept', 'Open the link and accept', 'Open the link from your email. No password is needed. Press Accept task.', 'Email లోని link తెరవండి. Password అక్కర్లేదు. Accept task నొక్కండి.'),
      step('worker-start', 'Start at the place', 'Go to the place and press I am at the place, start work.', 'అక్కడికి వెళ్ళి start work నొక్కండి.'),
      step('worker-submit', 'Send photos', 'When finished, add photos, write what you did and press Submit finished work.', 'పని అయ్యాక photos పెట్టి, ఏం చేశారో రాసి Submit finished work నొక్కండి.'),
    ],
  },
  {
    id: 'admin',
    title: 'Campus admin',
    steps: [
      step('admin-dashboard', 'See the campus', 'The dashboard shows totals and charts. Use the menu on the left for setup.', 'Dashboard లో totals, charts ఉంటాయి. Setup కోసం ఎడమ menu వాడండి.'),
      step('admin-departments', 'Departments and HODs', 'Under Departments, assign an HOD to each department.', 'Departments లో ప్రతి department కి HOD ని assign చేయండి.'),
      step('admin-workers', 'Add workers', 'Under Workers, add plumbers, electricians and others with their email and mobile.', 'Workers లో plumbers, electricians email, mobile తో add చేయండి.'),
      step('admin-insights', 'Insights', 'Insights shows what needs inspection, such as repeated water leaks in one place.', 'Insights లో ఒకే చోట మళ్ళీ మళ్ళీ వచ్చే సమస్యలు కనిపిస్తాయి.'),
    ],
  },
]
