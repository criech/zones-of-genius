// 14 daily questions with zone metadata
// Note: Users do NOT see which zone a question targets
// Days 9, 10, 12 are "all zones" — user gives open input, AI categorizes
// Day 13 is "leaving behind" — identity/role shedding
// Day 14 is synthesis/meta-reflection

export const DAILY_QUESTIONS = [
  {
    day: 1,
    zone: 'genius',
    question: "What's something you did recently where time just disappeared — what were you doing, and how were you doing it?"
  },
  {
    day: 2,
    zone: 'incompetence',
    question: "What did you put off this week — and what did you do instead?"
  },
  {
    day: 3,
    zone: 'excellence',
    question: "What did someone thank you for recently that you were quietly a little tired of being asked to do?"
  },
  {
    day: 4,
    zone: 'competence',
    question: "What have you been doing out of habit or obligation that used to feel meaningful but doesn't anymore?"
  },
  {
    day: 5,
    zone: 'genius',
    question: "When did you last feel most like yourself at work? What was actually happening — the task, the context, the people?"
  },
  {
    day: 6,
    zone: 'excellence',
    question: "What's something you're known for that you'd quietly like to do less of?"
  },
  {
    day: 7,
    zone: 'competence',
    question: "What would you immediately stop doing if you could — and what's actually kept you from stopping?"
  },
  {
    day: 8,
    zone: 'genius',
    question: "What do you find yourself thinking or doing even when no one's asking, even when there's no obvious reason?"
  },
  {
    day: 9,
    zone: 'all',
    question: "Looking back at today: what gave you energy, and what cost you energy? (Name 3 of each.)"
  },
  {
    day: 10,
    zone: 'all',
    question: "Same question, but go back further. Think about a role or project you loved. What specifically was energizing about it?"
  },
  {
    day: 11,
    zone: 'genius',
    question: "What's something you've gotten better at not because you tried, but because you were just drawn to it?"
  },
  {
    day: 12,
    zone: 'all',
    question: "What condition, when it's missing, makes everything harder — in the work itself, or in how you're working?"
  },
  {
    day: 13,
    zone: 'leaving_behind',
    question: "What identity or role have you been carrying that may not belong in what's next?"
  },
  {
    day: 14,
    zone: 'synthesis',
    question: "What surprised you over these two weeks? What kept coming up that you want to pay attention to?"
  }
];
