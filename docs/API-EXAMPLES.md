# API examples

Real answers from the running app with its demo data. Every name, ID and photo here is made up. Lists show their first item only.
The full contract is in `API.md`. Rebuild this page with `node scripts/api-examples.js` while the app is running.

## Departments for the sign-up form

`GET /api/public/options` as nobody, answers 200

```json
{
  "departments": [
    {
      "id": "6b31f319edd31c6953541dc3",
      "name": "Civil Engineering",
      "code": "CIVIL",
      "isCommonArea": false
    },
    "... 5 more"
  ],
  "securityPhone": null,
  "twoFactor": false
}
```

## Campus map

`GET /api/public/map` as nobody, answers 200

```json
{
  "blocks": [
    {
      "department": {
        "id": "6b31f319edd31c6953541dc3",
        "name": "Civil Engineering",
        "code": "CIVIL",
        "isCommonArea": false
      },
      "block": "Civil Block",
      "open": 1,
      "priority": 2,
      "high": false
    },
    "... 11 more"
  ],
  "totals": {
    "open": 13,
    "resolved": 20
  }
}
```

## Who is logged in

`GET /api/auth/me` as student, answers 200

```json
{
  "user": {
    "id": "6b31f319edd31c6953541dde",
    "name": "Ananya Rao",
    "email": "student@example.com",
    "collegeEmail": null,
    "mobile": "9000000004",
    "role": "student",
    "department": {
      "id": "6b31f319edd31c6953541da6",
      "name": "Computer Science and Engineering",
      "code": "CSE",
      "isCommonArea": false
    },
    "rollNo": "22DEMO0501",
    "regNo": null,
    "photo": null,
    "accountStatus": "active",
    "rejectReason": null,
    "mustChangePassword": false,
    "isSample": false,
    "createdAt": "2026-11-18T08:26:49.148Z",
    "approvedAt": "2026-11-18T13:26:49.148Z"
  }
}
```

## Nobody is logged in

`GET /api/auth/me` as nobody, answers 200

```json
{
  "user": null
}
```

## Places for the report form

`GET /api/locations` as student, answers 200

```json
{
  "departments": [
    {
      "id": "6b31f319edd31c6953541dc3",
      "name": "Civil Engineering",
      "code": "CIVIL",
      "isCommonArea": false,
      "locations": [
        {
          "id": "6b31f319edd31c6953541dc6",
          "block": "Civil Block",
          "floor": "1st floor",
          "name": "Drawing hall",
          "label": "Civil Block, 1st floor, Drawing hall",
          "active": true
        },
        "... 3 more"
      ]
    },
    "... 6 more"
  ]
}
```

## List of issues

`GET /api/issues?category=water&status=open` as student, answers 200

```json
{
  "items": [
    {
      "id": "6b31f31bedd31c6953541e8c",
      "code": "GC-0024",
      "category": "water",
      "severity": "medium",
      "description": "Two hand-wash taps do not close fully during the lunch rush.",
      "status": "pending",
      "priority": 9,
      "verified": true,
      "supportCount": 4,
      "verifyCount": 1,
      "reopenCount": 0,
      "overdue": false,
      "dueAt": "2026-12-29T07:30:00.000Z",
      "createdAt": "2026-12-26T07:30:00.000Z",
      "resolvedAt": null,
      "photo": "/uploads/38539fad-2ddb-426f-b03a-8ce57fcd1c29.jpg",
      "department": {
        "id": "6b31f319edd31c6953541dc8",
        "name": "Common areas",
        "code": "COMMON",
        "isCommonArea": true
      },
      "location": {
        "id": "6b31f319edd31c6953541dcd",
        "block": "Canteen",
        "floor": "Ground floor",
        "name": "Wash area",
        "label": "Canteen, Ground floor, Wash area",
        "active": true
      },
      "exactSpot": null,
      "isSample": true,
      "isMine": false,
      "supportedByMe": false,
      "verifiedByMe": false,
      "needsCheck": false,
      "can": {
        "support": true,
        "verify": false
      }
    },
    "... 1 more"
  ],
  "page": 1,
  "pages": 1,
  "total": 2
}
```

## One issue, as a student sees it

`GET /api/issues/GC-0023` as student, answers 200

```json
{
  "issue": {
    "id": "6b31f31bedd31c6953541e84",
    "code": "GC-0023",
    "category": "water",
    "severity": "high",
    "description": "The flush valve is stuck open, and the overhead tank runs dry by afternoon.",
    "status": "resolved",
    "priority": 12,
    "verified": true,
    "supportCount": 4,
    "verifyCount": 1,
    "reopenCount": 0,
    "overdue": false,
    "dueAt": "2026-12-27T03:50:00.000Z",
    "createdAt": "2026-12-26T03:50:00.000Z",
    "resolvedAt": "2026-12-28T05:32:12.027Z",
    "photo": "/uploads/807a8bc7-d01a-48bf-83ea-66a4312d941d.jpg",
    "department": {
      "id": "6b31f319edd31c6953541dad",
      "name": "Information Technology",
      "code": "IT",
      "isCommonArea": false
    },
    "location": {
      "id": "6b31f319edd31c6953541db2",
      "block": "IT Block",
      "floor": "2nd floor",
      "name": "Washroom",
      "label": "IT Block, 2nd floor, Washroom",
      "active": true
    },
    "exactSpot": "First cubicle",
    "isSample": true,
    "isMine": false,
    "supportedByMe": true,
    "verifiedByMe": false,
    "needsCheck": false,
    "can": {
      "support": false,
      "verify": false,
      "start": false,
      "resolve": false,
      "setCategory": false,
      "remark": false,
      "hide": false,
      "move": false,
      "confirm": false,
      "reopen": false
    },
    "beforePhotos": [
      "/uploads/807a8bc7-d01a-48bf-83ea-66a4312d941d.jpg"
    ],
    "afterPhotos": [
      "/uploads/120f6858-c989-45f8-b910-5c1d346a4ce5.jpg"
    ],
    "remark": "Replaced the worn part and tested it for ten minutes.",
    "resolvedBy": {
      "name": "Dr. Suresh Varma",
      "role": "hod"
    },
    "resolutionHours": 49.7,
    "rating": null,
    "reporter": null,
    "history": [
      {
        "id": "6b31f31bedd31c6953541e85",
        "action": "reported",
        "note": null,
        "photo": null,
        "at": "2026-12-26T03:50:00.000Z",
        "who": "The reporter"
      },
      "... 8 more"
    ]
  }
}
```

## One issue, as its HOD sees it

`GET /api/issues/GC-0020` as IT HOD, answers 200

```json
{
  "issue": {
    "id": "6b31f31bedd31c6953541e6e",
    "code": "GC-0020",
    "category": "water",
    "severity": "medium",
    "description": "The wash basin pipe leaks onto the floor, and the entrance is slippery by noon.",
    "status": "in_progress",
    "priority": 8,
    "verified": true,
    "supportCount": 3,
    "verifyCount": 1,
    "reopenCount": 0,
    "overdue": true,
    "dueAt": "2026-12-26T04:45:00.000Z",
    "createdAt": "2026-12-23T04:45:00.000Z",
    "resolvedAt": null,
    "photo": "/uploads/807a8bc7-d01a-48bf-83ea-66a4312d941d.jpg",
    "department": {
      "id": "6b31f319edd31c6953541dad",
      "name": "Information Technology",
      "code": "IT",
      "isCommonArea": false
    },
    "location": {
      "id": "6b31f319edd31c6953541db2",
      "block": "IT Block",
      "floor": "2nd floor",
      "name": "Washroom",
      "label": "IT Block, 2nd floor, Washroom",
      "active": true
    },
    "exactSpot": "Below the middle basin",
    "isSample": true,
    "isMine": false,
    "supportedByMe": false,
    "verifiedByMe": false,
    "needsCheck": false,
    "can": {
      "support": false,
      "verify": false,
      "start": false,
      "resolve": true,
      "setCategory": true,
      "remark": true,
      "hide": true,
      "move": false,
      "confirm": false,
      "reopen": false
    },
    "beforePhotos": [
      "/uploads/807a8bc7-d01a-48bf-83ea-66a4312d941d.jpg"
    ],
    "afterPhotos": [],
    "remark": null,
    "resolvedBy": null,
    "resolutionHours": null,
    "rating": null,
    "reporter": {
      "id": "6b31f319edd31c6953541de4",
      "name": "Nikhil Barve",
      "role": "student",
      "department": {
        "id": "6b31f319edd31c6953541dad",
        "name": "Information Technology",
        "code": "IT",
        "isCommonArea": false
      },
      "rollNo": "23SAMPLE1207",
      "regNo": null,
      "mobile": "9000000015"
    },
    "history": [
      {
        "id": "6b31f31bedd31c6953541e6f",
        "action": "reported",
        "note": null,
        "photo": null,
        "at": "2026-12-23T04:45:00.000Z",
        "who": "The reporter"
      },
      "... 10 more"
    ]
  }
}
```

## My reports

`GET /api/issues/mine` as student, answers 200

```json
{
  "items": [
    {
      "id": "6b31f4f1cf744e8a1ddf90b4",
      "code": "GC-0033",
      "category": "water",
      "severity": "medium",
      "description": "Browser check: the second tap keeps dripping after it is closed.",
      "status": "resolved",
      "priority": 5,
      "verified": true,
      "supportCount": 0,
      "verifyCount": 1,
      "reopenCount": 1,
      "overdue": false,
      "dueAt": "2026-12-31T05:37:05.790Z",
      "createdAt": "2026-12-28T05:34:41.350Z",
      "resolvedAt": "2026-12-28T05:37:06.289Z",
      "photo": "/uploads/663157dc-55bb-4872-90ee-8b9622788f38.jpg",
      "department": {
        "id": "6b31f319edd31c6953541dad",
        "name": "Information Technology",
        "code": "IT",
        "isCommonArea": false
      },
      "location": {
        "id": "6b31f319edd31c6953541daf",
        "block": "IT Block",
        "floor": "1st floor",
        "name": "Lab 1",
        "label": "IT Block, 1st floor, Lab 1",
        "active": true
      },
      "exactSpot": "Second tap from the left",
      "isSample": false,
      "isMine": true,
      "supportedByMe": false,
      "verifiedByMe": false,
      "needsCheck": false,
      "can": {
        "support": false,
        "verify": false
      }
    },
    "... 3 more"
  ],
  "page": 1,
  "pages": 1,
  "total": 4,
  "counts": {
    "total": 4,
    "pending": 1,
    "in_progress": 0,
    "resolved": 3
  }
}
```

## Dashboard for the campus

`GET /api/dashboard` as student, answers 200

```json
{
  "scope": "campus",
  "department": null,
  "totals": {
    "total": 33,
    "pending": 8,
    "in_progress": 5,
    "resolved": 20,
    "overdue": 3
  },
  "byCategory": [
    {
      "category": "water",
      "total": 10,
      "pending": 1,
      "in_progress": 1,
      "resolved": 8
    },
    "... 4 more"
  ],
  "byDepartment": [
    {
      "department": {
        "id": "6b31f319edd31c6953541da6",
        "name": "Computer Science and Engineering",
        "code": "CSE",
        "isCommonArea": false
      },
      "total": 10,
      "pending": 1,
      "in_progress": 2,
      "resolved": 7
    },
    "... 6 more"
  ],
  "trend": [
    {
      "date": "2026-11-29",
      "reported": 1,
      "resolved": 0
    },
    "... 29 more"
  ],
  "averageResolutionHours": 53.4,
  "averageRating": {
    "stars": 4.3,
    "count": 18
  },
  "ratings": [
    {
      "department": {
        "id": "6b31f319edd31c6953541db9",
        "name": "Electrical and Electronics Engineering",
        "code": "EEE",
        "isCommonArea": false
      },
      "stars": 5,
      "count": 1
    },
    "... 4 more"
  ],
  "sdg": [
    {
      "goal": 6,
      "name": "Clean water and sanitation",
      "category": "water",
      "total": 10,
      "resolved": 8
    },
    "... 4 more"
  ],
  "mine": {
    "total": 4,
    "pending": 1,
    "in_progress": 0,
    "resolved": 3
  }
}
```

## Dashboard for one department

`GET /api/dashboard` as IT HOD, answers 200

```json
{
  "scope": "department",
  "department": {
    "id": "6b31f319edd31c6953541dad",
    "name": "Information Technology",
    "code": "IT",
    "isCommonArea": false
  },
  "totals": {
    "total": 10,
    "pending": 2,
    "in_progress": 1,
    "resolved": 7,
    "overdue": 1
  },
  "byCategory": [
    {
      "category": "water",
      "total": 4,
      "pending": 0,
      "in_progress": 1,
      "resolved": 3
    },
    "... 4 more"
  ],
  "byDepartment": [
    {
      "department": {
        "id": "6b31f319edd31c6953541dad",
        "name": "Information Technology",
        "code": "IT",
        "isCommonArea": false
      },
      "total": 10,
      "pending": 2,
      "in_progress": 1,
      "resolved": 7
    }
  ],
  "trend": [
    {
      "date": "2026-11-29",
      "reported": 0,
      "resolved": 0
    },
    "... 29 more"
  ],
  "averageResolutionHours": 49.5,
  "averageRating": {
    "stars": 4.3,
    "count": 6
  },
  "ratings": [
    {
      "department": {
        "id": "6b31f319edd31c6953541dad",
        "name": "Information Technology",
        "code": "IT",
        "isCommonArea": false
      },
      "stars": 4.3,
      "count": 6
    }
  ],
  "sdg": [
    {
      "goal": 6,
      "name": "Clean water and sanitation",
      "category": "water",
      "total": 4,
      "resolved": 3
    },
    "... 4 more"
  ],
  "mine": null
}
```

## Leaderboard and badges

`GET /api/leaderboard` as student, answers 200

```json
{
  "students": [
    {
      "rank": 1,
      "name": "Divya Teja",
      "department": {
        "id": "6b31f319edd31c6953541dad",
        "name": "Information Technology",
        "code": "IT",
        "isCommonArea": false
      },
      "resolved": 7,
      "badge": "Eco Warrior",
      "isMe": false
    },
    "... 4 more"
  ],
  "departments": [
    {
      "rank": 1,
      "department": {
        "id": "6b31f319edd31c6953541dad",
        "name": "Information Technology",
        "code": "IT",
        "isCommonArea": false
      },
      "total": 10,
      "resolved": 7,
      "resolutionRate": 0.7,
      "averageResolutionHours": 49.5,
      "averageRating": 4.3
    },
    "... 5 more"
  ],
  "me": {
    "resolved": 3,
    "badges": [
      {
        "key": "green_starter",
        "name": "Green Starter",
        "threshold": 1,
        "earned": true
      },
      "... 2 more"
    ],
    "next": {
      "name": "Eco Warrior",
      "remaining": 2
    }
  }
}
```

## Insights

`GET /api/insights` as IT HOD, answers 200

```json
{
  "items": [
    {
      "id": "overdue",
      "tone": "urgent",
      "category": null,
      "title": "1 issue is past its time limit",
      "detail": "GC-0020 is 2 days late.",
      "action": "Start work on the oldest one today, or add a remark that says what is holding it up.",
      "link": "/manage/queue?overdue=1&sort=oldest"
    },
    "... 1 more"
  ]
}
```

## Accounts waiting for approval

`GET /api/approvals` as CSE HOD, answers 200

```json
{
  "items": [
    {
      "id": "6b31f319edd31c6953541ddf",
      "name": "Kiran Babu",
      "email": "pending@example.com",
      "collegeEmail": null,
      "mobile": "9000000005",
      "role": "student",
      "department": {
        "id": "6b31f319edd31c6953541da6",
        "name": "Computer Science and Engineering",
        "code": "CSE",
        "isCommonArea": false
      },
      "rollNo": "24DEMO0517",
      "regNo": null,
      "photo": null,
      "accountStatus": "pending_approval",
      "rejectReason": null,
      "mustChangePassword": false,
      "isSample": false,
      "createdAt": "2026-12-28T02:26:49.148Z",
      "approvedAt": null,
      "hasIdCard": true,
      "departmentHasHod": true
    }
  ],
  "page": 1,
  "pages": 1,
  "total": 1,
  "pendingCount": 1
}
```

## Notifications

`GET /api/notifications` as IT HOD, answers 200

```json
{
  "items": [
    {
      "id": "6b31f581a28e555c64fe630c",
      "text": "GC-0033 is still broken: It started dripping again after an hour.",
      "link": "/issues/6b31f4f1cf744e8a1ddf90b4",
      "issueId": "6b31f4f1cf744e8a1ddf90b4",
      "createdAt": "2026-12-28T05:37:05.837Z",
      "readAt": null
    },
    "... 3 more"
  ],
  "unread": 4,
  "pendingApprovals": 0
}
```

## Error: not logged in

`GET /api/issues` as nobody, answers 401

```json
{
  "error": {
    "message": "Log in to continue.",
    "code": "LOGIN_REQUIRED"
  }
}
```

## Error: wrong role

`GET /api/approvals` as student, answers 403

```json
{
  "error": {
    "message": "Your account cannot do this."
  }
}
```

## Error: another department

`GET /api/issues/GC-0020` as CSE HOD, answers 404

```json
{
  "error": {
    "message": "We could not find that issue. It may have been moved or removed."
  }
}
```
