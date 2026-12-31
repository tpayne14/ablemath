/** The words of the plans page and of what a tier offers. Plain and short (docs/design-system.md, section 8). */
export const PLANS = {
  heading: "Plans and prices",
  intro: "Each plan has everything in the one above it. The board is free and needs no sign-in.",
  free: {
    name: "Free",
    price: "$0",
    points: [
      "The whole board, with every access support.",
      "One board kept in this browser, and board files to download and open.",
      "Join any number of classes as a student.",
    ],
  },
  educator: {
    name: "Individual Educator",
    price: "$60 a year or $7 a month",
    points: [
      "Classes, assignments, live class, marking, supports, goals and progress reports.",
      "Your boards saved online, in folders.",
      "No limits on classes or students.",
      "For one teacher: no co-teachers and no case managers.",
    ],
    trial: "Free for 30 days first, with real classes. No card needed.",
  },
  school: {
    name: "School and District",
    price: "About $40 per teacher per year",
    points: [
      "Everything in Individual Educator.",
      "Co-teachers, who can do everything the teacher does.",
      "Case managers, who see their students in every class.",
      "Admins for a school and for a district.",
      "Case managers and admins are free.",
    ],
  },
  ask: "Ask about a school license",
  subscribe: "Subscribe",
  startTrial: "Sign in to start a free trial",
} as const;

export const NEEDS_SCHOOL = "Co-teachers and case managers come with a school or district license.";

export const UNDER_13 = "To use AbleMath under 13, join your class with the code your teacher gives you.";

export const trialWords = (days: number) =>
  days === 1 ? "Your free trial ends today." : `Your free trial has ${days} days left, counting today.`;

export const endedWords = (on: string) =>
  `Your access ended on ${on}, so your own classes are read-only: they can be read and downloaded, but not changed.`;
