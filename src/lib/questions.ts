import type { Category, Difficulty, Question } from "./types";

export const QUESTIONS: Question[] = [
  // ---- Behavioral ----
  {
    id: "b-conflict",
    category: "behavioral",
    difficulty: "easy",
    prompt: "Tell me about a time you disagreed with a teammate. How did you handle it?",
    hints: [
      "Pick a disagreement about a decision, not a personality clash.",
      "Show what you did to understand their view before pushing yours.",
      "Close with the outcome and what you would repeat next time.",
    ],
    targetSeconds: 120,
    idealWords: [150, 330],
  },
  {
    id: "b-deadline",
    category: "behavioral",
    difficulty: "easy",
    prompt: "Describe a time you had to deliver under a tight deadline.",
    hints: [
      "State the deadline and what was at stake in one sentence.",
      "Explain how you prioritised and what you chose not to do.",
      "Give the result in numbers or dates if you can.",
    ],
    targetSeconds: 120,
    idealWords: [150, 330],
  },
  {
    id: "b-failure",
    category: "behavioral",
    difficulty: "medium",
    prompt: "Tell me about a project that did not go as planned. What did you learn?",
    hints: [
      "Own your part of the failure without blaming others.",
      "Spend most of the answer on what you changed afterwards.",
      "Name a concrete habit or process you now use.",
    ],
    targetSeconds: 120,
    idealWords: [150, 330],
  },
  {
    id: "b-ownership",
    category: "behavioral",
    difficulty: "medium",
    prompt: "Give an example of taking ownership of something outside your formal responsibilities.",
    hints: [
      "Explain why nobody else owned it.",
      "Use 'I' for the actions you personally took.",
      "Show the lasting effect, not only the immediate fix.",
    ],
    targetSeconds: 120,
    idealWords: [150, 330],
  },
  {
    id: "b-influence",
    category: "behavioral",
    difficulty: "medium",
    prompt: "Describe a time you influenced a decision without having authority.",
    hints: [
      "Name the people you needed to convince and what each cared about.",
      "Describe the evidence or prototype you used.",
      "Say what changed because of your influence.",
    ],
    targetSeconds: 135,
    idealWords: [170, 360],
  },
  {
    id: "b-ambiguity",
    category: "behavioral",
    difficulty: "medium",
    prompt: "Tell me about a time you worked with unclear requirements.",
    hints: [
      "Show how you reduced ambiguity: questions asked, assumptions written down.",
      "Mention how you checked your assumptions with stakeholders.",
      "End with how the work was received.",
    ],
    targetSeconds: 120,
    idealWords: [150, 330],
  },
  {
    id: "b-feedback",
    category: "behavioral",
    difficulty: "easy",
    prompt: "Tell me about a time you received difficult feedback.",
    hints: [
      "Pick feedback you acted on, not feedback you rebutted.",
      "Describe your first reaction honestly and briefly.",
      "Show the change in behaviour and who noticed it.",
    ],
    targetSeconds: 105,
    idealWords: [130, 300],
  },
  {
    id: "b-mentoring",
    category: "behavioral",
    difficulty: "easy",
    prompt: "Describe a time you helped a colleague grow.",
    hints: [
      "Describe what they struggled with, specifically.",
      "Explain your method: pairing, review comments, a plan.",
      "Share their progress after your help.",
    ],
    targetSeconds: 105,
    idealWords: [130, 300],
  },
  {
    id: "b-tradeoff",
    category: "behavioral",
    difficulty: "hard",
    prompt: "Tell me about a time you made a decision with incomplete data that had real cost if wrong.",
    hints: [
      "State what you knew, what you did not know, and the cost of waiting.",
      "Describe how you limited the downside (a rollback, a pilot).",
      "Be explicit about the result, including anything that went wrong.",
    ],
    targetSeconds: 150,
    idealWords: [190, 400],
  },
  {
    id: "b-conflict-priorities",
    category: "behavioral",
    difficulty: "hard",
    prompt: "Describe a time two stakeholders asked for conflicting things and you could not satisfy both.",
    hints: [
      "Name both asks and why each mattered.",
      "Describe how you reached a decision and who you involved.",
      "Show how you communicated the outcome to the stakeholder who lost.",
    ],
    targetSeconds: 150,
    idealWords: [190, 400],
  },
  {
    id: "b-raise-bar",
    category: "behavioral",
    difficulty: "hard",
    prompt: "Give an example of when you raised the quality bar on your team.",
    hints: [
      "Start with the quality problem and its cost.",
      "Explain how you got buy-in rather than imposing a rule.",
      "Measure the improvement: fewer incidents, faster reviews, and so on.",
    ],
    targetSeconds: 150,
    idealWords: [190, 400],
  },
  {
    id: "b-customer",
    category: "behavioral",
    difficulty: "medium",
    prompt: "Tell me about a time you went out of your way for a customer or user.",
    hints: [
      "Make the customer's problem concrete.",
      "Describe what you did beyond the expected effort.",
      "Close with what the customer or team gained.",
    ],
    targetSeconds: 120,
    idealWords: [150, 330],
  },

  // ---- System design ----
  {
    id: "s-url-shortener",
    category: "system-design",
    difficulty: "easy",
    prompt: "Design a URL shortening service.",
    hints: [
      "Clarify read/write ratio and expected links per day before drawing anything.",
      "Cover ID generation and collision handling.",
      "Discuss caching for hot links and expiry.",
    ],
    targetSeconds: 300,
    idealWords: [350, 800],
  },
  {
    id: "s-rate-limiter",
    category: "system-design",
    difficulty: "easy",
    prompt: "Design a rate limiter for a public API.",
    hints: [
      "Ask what is limited (user, key, IP) and whether limits are global or per node.",
      "Compare token bucket and sliding window.",
      "Explain where the counters live and what happens when they fail.",
    ],
    targetSeconds: 300,
    idealWords: [350, 800],
  },
  {
    id: "s-notifications",
    category: "system-design",
    difficulty: "medium",
    prompt: "Design a notification system that sends email, SMS and push messages.",
    hints: [
      "Separate request intake from delivery with a queue.",
      "Handle retries, deduplication and user preferences.",
      "Discuss provider failure and rate limits.",
    ],
    targetSeconds: 360,
    idealWords: [420, 900],
  },
  {
    id: "s-chat",
    category: "system-design",
    difficulty: "medium",
    prompt: "Design a one-to-one and group chat service.",
    hints: [
      "Pick a connection model (WebSocket, long polling) and justify it.",
      "Explain message ordering and delivery guarantees.",
      "Cover storage layout and offline users.",
    ],
    targetSeconds: 420,
    idealWords: [480, 1000],
  },
  {
    id: "s-feed",
    category: "system-design",
    difficulty: "medium",
    prompt: "Design a social media news feed.",
    hints: [
      "Compare fan-out on write and fan-out on read.",
      "Handle users with millions of followers.",
      "Discuss ranking inputs and cache layout.",
    ],
    targetSeconds: 420,
    idealWords: [480, 1000],
  },
  {
    id: "s-file-sync",
    category: "system-design",
    difficulty: "medium",
    prompt: "Design a file storage and sync service like a personal cloud drive.",
    hints: [
      "Chunk files and deduplicate by content hash.",
      "Explain how clients detect and resolve conflicts.",
      "Cover metadata storage separately from blob storage.",
    ],
    targetSeconds: 420,
    idealWords: [480, 1000],
  },
  {
    id: "s-search-autocomplete",
    category: "system-design",
    difficulty: "medium",
    prompt: "Design a search autocomplete (typeahead) system.",
    hints: [
      "Set a latency budget and estimate queries per second.",
      "Pick a data structure and how it is built offline.",
      "Discuss freshness versus cost of updates.",
    ],
    targetSeconds: 360,
    idealWords: [420, 900],
  },
  {
    id: "s-video-streaming",
    category: "system-design",
    difficulty: "hard",
    prompt: "Design a video streaming platform with upload, transcoding and playback.",
    hints: [
      "Estimate storage and egress before choosing components.",
      "Describe the transcoding pipeline and adaptive bitrate.",
      "Explain how a CDN fits and what happens on a cache miss.",
    ],
    targetSeconds: 480,
    idealWords: [550, 1100],
  },
  {
    id: "s-payments",
    category: "system-design",
    difficulty: "hard",
    prompt: "Design a payment processing service that must never double-charge.",
    hints: [
      "State consistency requirements up front.",
      "Use idempotency keys and explain how they are stored.",
      "Describe reconciliation and what you do on timeouts.",
    ],
    targetSeconds: 480,
    idealWords: [550, 1100],
  },
  {
    id: "s-distributed-cache",
    category: "system-design",
    difficulty: "hard",
    prompt: "Design a distributed key-value cache.",
    hints: [
      "Choose a partitioning scheme and explain rebalancing.",
      "Cover eviction policy and replication.",
      "Discuss hot keys and cache stampedes.",
    ],
    targetSeconds: 480,
    idealWords: [550, 1100],
  },
  {
    id: "s-ride-matching",
    category: "system-design",
    difficulty: "hard",
    prompt: "Design the matching service for a ride-hailing app.",
    hints: [
      "Describe how driver locations are indexed and updated.",
      "Explain how a match is chosen and how double assignment is prevented.",
      "Talk through peak-hour load and regional failure.",
    ],
    targetSeconds: 480,
    idealWords: [550, 1100],
  },
  {
    id: "s-metrics",
    category: "system-design",
    difficulty: "medium",
    prompt: "Design a metrics collection and alerting pipeline.",
    hints: [
      "Estimate data points per second and retention.",
      "Separate ingestion, storage and query paths.",
      "Explain how alert evaluation stays reliable during an outage.",
    ],
    targetSeconds: 420,
    idealWords: [480, 1000],
  },
];

export const CATEGORY_LABEL: Record<Category, string> = {
  behavioral: "Behavioral",
  "system-design": "System design",
};

export const DIFFICULTY_ORDER: Difficulty[] = ["easy", "medium", "hard"];

export function getQuestion(id: string): Question | undefined {
  return QUESTIONS.find((q) => q.id === id);
}

export function filterQuestions(category: Category, difficulty: Difficulty | "all"): Question[] {
  return QUESTIONS.filter((q) => q.category === category && (difficulty === "all" || q.difficulty === difficulty));
}

export function formatSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}
