import type {
  Analysis,
  FillerResult,
  ImprovementPrompt,
  InputMode,
  LengthResult,
  OwnershipResult,
  PaceResult,
  Question,
  Severity,
  StructureComponent,
  StructureResult,
} from "./types";

/* -------------------------------------------------------------------------- */
/* Text helpers                                                               */
/* -------------------------------------------------------------------------- */

const WORD_RE = /[\p{L}\p{N}]+(?:['-][\p{L}\p{N}]+)*/gu;

/** Lowercase and straighten curly quotes without changing string length. */
export function foldText(text: string): string {
  return text.replace(/[\u2018\u2019]/g, "'").toLowerCase();
}

export function countWords(text: string): number {
  return foldText(text).match(WORD_RE)?.length ?? 0;
}

/** True when most letters are outside the Latin script. The cue rules only understand English. */
export function isMostlyNonLatin(text: string): boolean {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (letters === 0) return false;
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  return latin / letters < 0.5;
}

/** Join a speech recognition result onto the running transcript. */
export function appendSpeech(previous: string, addition: string): string {
  const add = addition.trim();
  if (!add) return previous;
  if (!previous.trim()) return add;
  return /\s$/.test(previous) ? previous + add : `${previous} ${add}`;
}

/* -------------------------------------------------------------------------- */
/* Cue engine shared by STAR and system-design structure detection            */
/* -------------------------------------------------------------------------- */

interface Hit {
  text: string;
  index: number;
}

interface Cue {
  find: (folded: string) => Hit[];
  weight: number;
  /** Maximum number of hits that contribute weight. */
  cap?: number;
  /** False for cues that already contain the subject, such as "i built": "with no budget i built" is not negated. */
  lookBack?: boolean;
}

interface ComponentSpec {
  key: string;
  label: string;
  cues: Cue[];
}

function rx(re: RegExp): (folded: string) => Hit[] {
  const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
  return (folded) => {
    const out: Hit[] = [];
    for (const m of folded.matchAll(new RegExp(re.source, flags))) {
      out.push({ text: m[0], index: m.index ?? 0 });
    }
    return out;
  };
}

/**
 * Words after "I" that are not actions: wants, thoughts and feelings, auxiliaries, modals, state verbs,
 * negators and function words. Any other lowercase word after "I" counts as the action verb, so an
 * unusual verb is not missed just because it is absent from a list.
 */
const NON_ACTION_VERBS = new Set([
  "needed", "wanted", "hoped", "worried", "realized", "realised", "noticed", "learned", "learnt", "felt",
  "thought", "expected", "supposed", "tasked", "assigned", "wished", "feared", "believed", "agreed",
  "enjoyed", "loved", "liked", "excited", "pleased", "embarrassed", "surprised", "concerned",
  "think", "know", "knew", "believe", "guess", "mean", "feel", "want", "need", "hope", "wish", "like", "love",
  "hate", "prefer", "understand", "remember", "wonder", "doubt", "suppose", "agree", "enjoy",
  "am", "was", "were", "be", "been", "have", "has", "had", "having", "do", "does", "can", "could", "will",
  "would", "shall", "should", "may", "might", "must", "ought",
  "not", "never", "no", "nothing", "also", "always", "still", "only", "even", "ever", "already", "usually",
  "often", "sometimes", "rarely", "both", "either", "all", "and", "or", "but", "so", "the", "an", "to", "of",
  "in", "on", "at", "for", "with", "without", "my", "our", "we", "you", "it", "that", "this", "as", "if",
  "when", "while", "because", "than", "by", "from", "about", "myself",
]);

const IRREGULAR_ACTION_VERBS = new Set([
  "built", "led", "wrote", "ran", "made", "took", "chose", "began", "drove", "held", "met", "sent",
  "taught", "spoke", "found", "brought", "set", "did", "gave", "got", "put", "split", "cut", "shipped",
  "used", "rebuilt", "rewrote", "dug", "drew", "sold", "spent", "kept", "told", "saw", "fed", "won", "paid",
  "read", "stood", "bought", "grew",
]);

/** Verbs after the first one in a list ("I built X, wrote Y and cut Z") must look like past-tense verbs. */
function isListedActionVerb(verb: string): boolean {
  if (NON_ACTION_VERBS.has(verb)) return false;
  return IRREGULAR_ACTION_VERBS.has(verb) || (verb.length > 4 && verb.endsWith("ed"));
}

/** "I built X" plus the verbs that follow in the same sentence: "I diagnosed X, rolled back Y and wrote Z". */
function firstPersonActions(folded: string): Hit[] {
  const out: Hit[] = [];
  const re = /\bi(?:, [a-z ]{1,40},)? (?:(?:also|then|first|quickly|immediately|personally|really|just|finally|next|not only|not just) )*([a-z]+(?:'[a-z]+)?)/g;
  for (const m of folded.matchAll(re)) {
    // Contractions ("didn't", "i'd") and one- or two-letter words are never the verb.
    if (m[1].length < 3 || m[1].includes("'") || NON_ACTION_VERBS.has(m[1])) continue;
    const index = m.index ?? 0;
    out.push({ text: m[0], index });
    const restStart = index + m[0].length;
    const rest = folded.slice(restStart).split(/[.!?;\n]/, 1)[0];
    for (const l of rest.matchAll(/(?:,|\band\b|\bthen\b) (?:(?:and|then) )*([a-z]+)\b/g)) {
      if (isListedActionVerb(l[1])) out.push({ text: l[1], index: restStart + (l.index ?? 0) + l[0].length - l[1].length });
    }
  }
  return out;
}

const NEGATOR = /^(?:not|never|no|nothing|without|nobody|none)$|n't$/;

/**
 * A cue is negated when a negator sits directly after it ("i did not ...", "i never ...") or, unless
 * `lookBack` is off, within three words before it in the same clause. "not only" is not a negation.
 */
function isNegated(folded: string, hit: Hit, lookBack: boolean): boolean {
  if (lookBack) {
    const clause = folded.slice(0, hit.index).split(/[.!?;,\n]/).pop() ?? "";
    const before = clause.trim().split(/\s+/).slice(-3);
    if (before.some((t) => NEGATOR.test(t))) return true;
  }
  const after = folded.slice(hit.index + hit.text.length);
  return /^\s+(?:not(?! (?:only|just|merely|simply)\b)|never\b|nothing\b|nobody\b|no one\b)|^\s+\S*n't\b/.test(after);
}

/**
 * 1 for ordinary text, falling to 0 when most word triples are repeats.
 * Repeating the same cue phrases over and over must not read as structure.
 */
function distinctnessFactor(folded: string): number {
  const words = folded.match(WORD_RE) ?? [];
  const triples = words.length - 2;
  if (triples < 12) return 1;
  const seen = new Set<string>();
  for (let i = 0; i < triples; i++) seen.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  return Math.min(1, Math.max(0, (seen.size / triples - 0.4) / 0.4));
}

function evaluateComponent(folded: string, spec: ComponentSpec, distinctness: number): StructureComponent {
  let sum = 0;
  const evidence: string[] = [];
  for (const cue of spec.cues) {
    // Identical phrases count once, so repeating one cue cannot add weight.
    const seen = new Set<string>();
    const hits = cue.find(folded).filter((h) => {
      const phrase = h.text.replace(/\s+/g, " ").trim();
      if (seen.has(phrase) || isNegated(folded, h, cue.lookBack !== false)) return false;
      seen.add(phrase);
      return true;
    });
    if (hits.length === 0) continue;
    const counted = Math.min(hits.length, cue.cap ?? 1);
    sum += cue.weight * counted * distinctness;
    for (const h of hits.slice(0, counted)) {
      const phrase = h.text.replace(/\s+/g, " ").trim();
      if (phrase && !evidence.includes(phrase) && evidence.length < 4) evidence.push(phrase);
    }
  }
  const detected = sum >= 1;
  return {
    key: spec.key,
    label: spec.label,
    detected,
    score: Math.min(100, Math.round(sum * 100)),
    evidence,
  };
}

function evaluate(kind: StructureResult["kind"], text: string, specs: ComponentSpec[]): StructureResult {
  const folded = foldText(text);
  const distinctness = distinctnessFactor(folded);
  const components = specs.map((s) => evaluateComponent(folded, s, distinctness));
  const detectedCount = components.filter((c) => c.detected).length;
  return { kind, components, detectedCount, total: components.length };
}

/* -------------------------------------------------------------------------- */
/* STAR detection (behavioral)                                                */
/* -------------------------------------------------------------------------- */

const STAR_SPECS: ComponentSpec[] = [
  {
    key: "situation",
    label: "Situation",
    cues: [
      { find: rx(/\b(?:when|while) i (?:was|were|worked|joined|led|started)\b/), weight: 1 },
      {
        find: rx(/\b(?:at|in) (?:my|a|the) (?:previous|last|current|former|old|first) (?:job|role|company|team|position|project)\b/),
        weight: 1,
      },
      { find: rx(/\b(?:the )?(?:situation|context|background) (?:was|is)\b|\b(?:situation|context|background) ?[:\u2013\u2014] ?\w/), weight: 1 },
      {
        find: rx(/\b(?:we|i) (?:had|were having|was having|faced|ran into|hit) (?:a|an) (?:problem|issue|incident|outage|deadline|conflict|disagreement|bug|delay)\b/),
        weight: 1,
      },
      { find: rx(/\b(?:last|previous) (?:year|quarter|month|summer|sprint)\b|\bin 20\d\d\b/), weight: 0.5 },
      { find: rx(/\b(?:our|my) (?:team|company|project|service|product|customer|manager|org)\b/), weight: 0.5, cap: 2 },
      { find: rx(/\bone (?:time|day)\b|\bonce\b|\bat one point\b/), weight: 0.5 },
      { find: rx(/\b(?:we were|there was|it was) (?:facing|dealing|struggling|working|in the middle)\b/), weight: 0.5 },
    ],
  },
  {
    key: "task",
    label: "Task",
    cues: [
      { find: rx(/\bmy (?:task|goal|job|responsibility|objective|role|assignment|mandate) (?:was|were|is)\b|\b(?:task|goal|objective) ?[:\u2013\u2014] ?\w/), weight: 1 },
      { find: rx(/\bi (?:was|got|had been|'d been) (?:responsible|tasked|asked|assigned|expected|accountable|given)\b/), weight: 1 },
      { find: rx(/\bi (?:needed|had|have|wanted|was supposed|was required) to\b/), weight: 1 },
      { find: rx(/\bthe (?:goal|objective|challenge|problem|deadline|requirement|ask) (?:was|is)\b/), weight: 1 },
      { find: rx(/\bwe (?:needed|had|wanted) to\b/), weight: 0.5, cap: 2 },
      { find: rx(/\bin order to\b|\bso that\b|\bwith the goal\b|\baimed to\b/), weight: 0.5, cap: 2 },
    ],
  },
  {
    key: "action",
    label: "Action",
    cues: [
      { find: firstPersonActions, weight: 1, cap: 4, lookBack: false },
      {
        find: rx(/\bwe (?:then )?(?:implemented|built|created|decided|introduced|rolled out|migrated|launched|set up|designed|agreed)\b/),
        weight: 0.5,
        cap: 2,
      },
      { find: rx(/\b(?:first|second|third|then|next|after that|finally|step by step)\b/), weight: 0.25, cap: 2 },
    ],
  },
  {
    key: "result",
    label: "Result",
    cues: [
      {
        find: rx(/\bas a (?:direct )?result\b|\bthe (?:end )?result (?:was|is)\b|\bresult ?[:\u2013\u2014] ?\w|\bas a consequence\b|\bended up\b|\bin the end\b|\bthe outcome\b|\bwhich (?:allowed|helped)\b/),
        weight: 1,
      },
      {
        find: rx(/\b(?:reduced|increased|improved|saved|cut|grew|boosted|decreased|lowered|raised|doubled|tripled|eliminated|shipped|delivered|launched|achieved|exceeded|accelerated|prevented|avoided|won)\b/),
        weight: 0.5,
        cap: 2,
      },
      {
        find: rx(/\b\d+(?:\.\d+)?\s?(?:%|percent\b|x\b|times\b|hours?\b|days?\b|weeks?\b|minutes?\b|ms\b|seconds?\b|k\b|million\b|dollars\b)/),
        weight: 1,
      },
      { find: rx(/\b(?:i|we) learned\b|\bthe (?:lesson|takeaway)\b|\bnext time\b|\bin hindsight\b|\blooking back\b/), weight: 0.5 },
    ],
  },
];

export function detectStar(text: string): StructureResult {
  return evaluate("star", text, STAR_SPECS);
}

/* -------------------------------------------------------------------------- */
/* System design structure detection                                          */
/* -------------------------------------------------------------------------- */

const DESIGN_SPECS: ComponentSpec[] = [
  {
    key: "requirements",
    label: "Requirements",
    cues: [
      { find: rx(/\brequirements?\b/), weight: 1 },
      { find: rx(/\bnon-functional\b|\bfunctional\b/), weight: 1 },
      { find: rx(/\b(?:let me|can i|should we|i'd like to|i would like to) (?:ask|clarify|confirm)\b/), weight: 1 },
      { find: rx(/\b(?:assume|assuming|assumption|in scope|out of scope|scope|clarify|clarifying)\b/), weight: 0.5, cap: 2 },
      { find: rx(/\buse cases?\b/), weight: 0.5 },
    ],
  },
  {
    key: "scale",
    label: "Scale",
    cues: [
      {
        find: rx(/\b\d[\d,.]*\s?(?:k|m|million|billion|thousand)?\s?(?:qps|rps|requests?(?: per| a)? ?(?:second|sec|day|minute)?|users|dau|mau|gb|tb|pb|mb|writes?|reads?)\b/),
        weight: 1,
      },
      {
        find: rx(/\b(?:qps|rps|throughput|dau|mau|back[- ]of[- ]the[- ]envelope|estimate|estimation|capacity|per second|storage|bandwidth|peak|traffic)\b/),
        weight: 0.5,
        cap: 2,
      },
      { find: rx(/\b(?:million|billion)\b/), weight: 0.5 },
    ],
  },
  {
    key: "design",
    label: "Core design",
    cues: [
      { find: rx(/\b(?:api|endpoint|rest|grpc)\b/), weight: 0.5 },
      {
        find: rx(/\b(?:database|datastore|data store|sql|nosql|dynamodb|postgres|mysql|redis|cassandra|s3|table|schema)\b/),
        weight: 0.5,
        cap: 2,
      },
      {
        find: rx(/\b(?:cache|caching|cdn|queue|kafka|sqs|load balancer|gateway|worker|service|microservice|shard|sharding|partition|index|stream)\b/),
        weight: 0.5,
        cap: 3,
      },
      { find: rx(/\b(?:high[- ]level|architecture|components?|data flow|diagram)\b/), weight: 0.5 },
    ],
  },
  {
    key: "tradeoffs",
    label: "Trade-offs",
    cues: [
      { find: rx(/\btrade-?offs?\b/), weight: 1 },
      {
        find: rx(/\b(?:bottleneck|single point of failure|spof|failures?|fail-?over|retry|retries|backpressure|hot (?:key|partition|shard))\b/),
        weight: 0.5,
        cap: 2,
      },
      {
        find: rx(/\b(?:consistency|availability|latency|durability|cap theorem|eventual|eventually)\b/),
        weight: 0.5,
        cap: 2,
      },
      {
        find: rx(/\b(?:alternatively|alternative|instead|versus|downside|pros and cons|monitoring|metrics|alarms?)\b/),
        weight: 0.5,
        cap: 2,
      },
    ],
  },
];

export function detectDesign(text: string): StructureResult {
  return evaluate("design", text, DESIGN_SPECS);
}

/* -------------------------------------------------------------------------- */
/* Filler words                                                               */
/* -------------------------------------------------------------------------- */

export interface FillerHit {
  start: number;
  end: number;
  phrase: string;
}

const SIMPLE_FILLERS: Array<[string, RegExp]> = [
  ["um", /\b(?:um+|uhm+)\b/g],
  ["uh", /\buh+\b/g],
  ["er", /\ber+m?\b/g],
  ["hmm", /\bhm+\b/g],
  ["you know", /\byou know\b(?! (?:what|that|how|where|when|why|if|the)\b)/g],
  ["i mean", /\bi mean\b/g],
  ["basically", /\bbasically\b/g],
  ["literally", /\bliterally\b/g],
  ["honestly", /\bhonestly\b/g],
  ["actually", /\bactually\b/g],
  ["obviously", /\bobviously\b/g],
  ["or whatever", /\bor whatever\b/g],
  ["and stuff", /\band stuff\b/g],
];

const NOUN_DETERMINERS = /\b(?:this|that|these|those|what|which|some|any|every|each|same|different|a|the|one|another|of|all|many|no|other)\s+$/;
const LIKE_BLOCKED_NEXT = /^\s+(?:to|this|that|a|an|the|my|our|your|their|some|any|what|how)\b/;
const LIKE_LEAD_IN = /\b(?:was|were|is|am|are|it's|and|so|just|be|i'm)\s+$/;

/** Find filler words and phrases with character offsets into the original string. */
export function findFillers(text: string): FillerHit[] {
  const folded = foldText(text);
  const hits: FillerHit[] = [];

  for (const [phrase, re] of SIMPLE_FILLERS) {
    for (const m of folded.matchAll(re)) {
      const start = m.index ?? 0;
      hits.push({ start, end: start + m[0].length, phrase });
    }
  }

  for (const phrase of ["sort of", "kind of"]) {
    const re = new RegExp(`\\b${phrase}\\b`, "g");
    for (const m of folded.matchAll(re)) {
      const start = m.index ?? 0;
      if (NOUN_DETERMINERS.test(folded.slice(0, start))) continue;
      hits.push({ start, end: start + phrase.length, phrase });
    }
  }

  for (const m of folded.matchAll(/\blike\b/g)) {
    const start = m.index ?? 0;
    const before = folded.slice(0, start);
    const after = folded.slice(start + 4);
    const commaAdjacent = /,\s*$/.test(before) || /^\s*,/.test(after);
    const leadIn = LIKE_LEAD_IN.test(before) && !LIKE_BLOCKED_NEXT.test(after);
    if (commaAdjacent || leadIn) hits.push({ start, end: start + 4, phrase: "like" });
  }

  return hits.sort((a, b) => a.start - b.start);
}

export function countFillers(text: string): FillerResult {
  const hits = findFillers(text);
  const byPhrase: Record<string, number> = {};
  for (const h of hits) byPhrase[h.phrase] = (byPhrase[h.phrase] ?? 0) + 1;
  const words = countWords(text);
  const per100Words = words === 0 ? 0 : Math.round((hits.length / words) * 1000) / 10;
  return { total: hits.length, byPhrase, per100Words };
}

/* -------------------------------------------------------------------------- */
/* Pace                                                                       */
/* -------------------------------------------------------------------------- */

export const PACE_GOOD_RANGE: [number, number] = [120, 170];

export function computePace(words: number, durationSeconds: number, inputMode: InputMode): PaceResult {
  const basis = inputMode === "text" ? "typed" : "spoken";
  if (words === 0 || durationSeconds < 5) {
    return { wpm: null, label: basis === "typed" ? "not-graded" : "insufficient-data", basis };
  }
  const wpm = Math.round(words / (durationSeconds / 60));
  if (basis === "typed") return { wpm, label: "not-graded", basis };
  if (durationSeconds < 20 || words < 20) return { wpm, label: "insufficient-data", basis };
  if (wpm < 90) return { wpm, label: "very-slow", basis };
  if (wpm < PACE_GOOD_RANGE[0]) return { wpm, label: "slow", basis };
  if (wpm <= PACE_GOOD_RANGE[1]) return { wpm, label: "good", basis };
  if (wpm <= 200) return { wpm, label: "fast", basis };
  return { wpm, label: "very-fast", basis };
}

/* -------------------------------------------------------------------------- */
/* Length and ownership                                                       */
/* -------------------------------------------------------------------------- */

export function checkLength(
  words: number,
  durationSeconds: number,
  question: Pick<Question, "idealWords" | "targetSeconds">,
  inputMode: InputMode,
): LengthResult {
  const [min, max] = question.idealWords;
  const label = words === 0 ? "empty" : words < min ? "too-short" : words > max ? "too-long" : "good";
  const overTime = inputMode !== "text" && durationSeconds > question.targetSeconds * 1.5;
  return {
    label,
    words,
    idealWords: question.idealWords,
    targetSeconds: question.targetSeconds,
    durationSeconds,
    overTime,
  };
}

export function countOwnership(text: string): OwnershipResult {
  const folded = foldText(text);
  return {
    i: folded.match(/\bi\b/g)?.length ?? 0,
    we: folded.match(/\b(?:we|our)\b/g)?.length ?? 0,
  };
}

/* -------------------------------------------------------------------------- */
/* Improvement prompts                                                        */
/* -------------------------------------------------------------------------- */

const STAR_FIXES: Record<string, { severity: Severity; text: string }> = {
  situation: {
    severity: "medium",
    text: "Set the scene in one or two sentences: where you were, which team, and what was happening.",
  },
  task: {
    severity: "medium",
    text: "State your own responsibility explicitly, for example \"My goal was to...\" or \"I was responsible for...\".",
  },
  action: {
    severity: "high",
    text: "Describe the specific steps you took. Use \"I\" with past-tense verbs, such as \"I built...\" or \"I proposed...\".",
  },
  result: {
    severity: "high",
    text: "Finish with the outcome, ideally with a number, and say what you learned.",
  },
};

const DESIGN_FIXES: Record<string, { severity: Severity; text: string }> = {
  requirements: {
    severity: "high",
    text: "Open by clarifying functional and non-functional requirements and stating your assumptions.",
  },
  scale: {
    severity: "medium",
    text: "Add a quick estimate: users, requests per second and storage. Numbers justify later choices.",
  },
  design: {
    severity: "high",
    text: "Name the main components (API, storage, cache, queue) and show how data flows between them.",
  },
  tradeoffs: {
    severity: "medium",
    text: "Close with trade-offs, bottlenecks and failure modes, and say what you would build first.",
  },
};

const SEVERITY_RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

export function buildPrompts(input: {
  question: Pick<Question, "category" | "idealWords" | "targetSeconds">;
  wordCount: number;
  durationSeconds: number;
  structure: StructureResult;
  fillers: FillerResult;
  pace: PaceResult;
  length: LengthResult;
  ownership: OwnershipResult;
  hasNumbers: boolean;
  nonEnglish: boolean;
}): ImprovementPrompt[] {
  const { question, wordCount, structure, fillers, pace, length, ownership, hasNumbers, nonEnglish } = input;

  if (nonEnglish) {
    return [
      {
        id: "non-english",
        severity: "high",
        text: "Feedback is English-only for now. Your answer was captured and can be saved, but it was not scored.",
      },
    ];
  }

  if (wordCount === 0) {
    return [
      {
        id: "empty",
        severity: "high",
        text: "No answer was captured. Speak or type your answer, then finish the session to get feedback.",
      },
    ];
  }

  const prompts: ImprovementPrompt[] = [];
  const fixes = structure.kind === "star" ? STAR_FIXES : DESIGN_FIXES;
  for (const c of structure.components) {
    if (!c.detected) prompts.push({ id: `missing-${c.key}`, ...fixes[c.key] });
  }

  if (wordCount >= 10 && fillers.total > 0 && fillers.per100Words >= 2) {
    const top = Object.entries(fillers.byPhrase)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([p, n]) => `"${p}" x${n}`)
      .join(", ");
    prompts.push({
      id: "fillers",
      severity: fillers.per100Words >= 4 ? "high" : "medium",
      text: `${fillers.total} filler words (${fillers.per100Words} per 100 words): ${top}. Replace them with a short silent pause.`,
    });
  }

  if (pace.label === "very-slow" || pace.label === "slow") {
    prompts.push({
      id: "pace-slow",
      severity: pace.label === "very-slow" ? "high" : "medium",
      text: `Pace was ${pace.wpm} words per minute, below the ${PACE_GOOD_RANGE[0]}-${PACE_GOOD_RANGE[1]} target. Rehearse the opening so you can start fluently.`,
    });
  } else if (pace.label === "fast" || pace.label === "very-fast") {
    prompts.push({
      id: "pace-fast",
      severity: pace.label === "very-fast" ? "high" : "medium",
      text: `Pace was ${pace.wpm} words per minute, above the ${PACE_GOOD_RANGE[0]}-${PACE_GOOD_RANGE[1]} target. Pause at the end of each point.`,
    });
  }

  if (length.label === "too-short") {
    prompts.push({
      id: "length-short",
      severity: "medium",
      text: `The answer was ${wordCount} words. A well-sized answer here runs ${length.idealWords[0]}-${length.idealWords[1]} words. Add one concrete detail to each part.`,
    });
  } else if (length.label === "too-long") {
    prompts.push({
      id: "length-long",
      severity: "medium",
      text: `The answer was ${wordCount} words, above the ${length.idealWords[1]} suggested. Cut background and keep the decisions and outcome.`,
    });
  }
  if (length.overTime) {
    prompts.push({
      id: "over-time",
      severity: "low",
      text: `You used ${Math.round(length.durationSeconds)} seconds against a ${length.targetSeconds} second target.`,
    });
  }

  if (question.category === "behavioral") {
    if (wordCount >= 40 && ownership.we >= 5 && ownership.we > ownership.i * 2) {
      prompts.push({
        id: "ownership",
        severity: "medium",
        text: `You said "we" or "our" ${ownership.we} times and "I" ${ownership.i} times. Make clear which parts you personally did.`,
      });
    }
    if (wordCount >= 60 && !hasNumbers) {
      prompts.push({
        id: "numbers",
        severity: "low",
        text: "Add at least one number (percent, time saved, people affected) to make the result concrete.",
      });
    }
  }

  prompts.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  const trimmed = prompts.slice(0, 6);
  if (trimmed.length === 0) {
    trimmed.push({
      id: "keep-going",
      severity: "low",
      text: "These checks found nothing to fix. Try a harder question or a shorter time limit to keep stretching.",
    });
  }
  return trimmed;
}

/* -------------------------------------------------------------------------- */
/* Public entry point                                                         */
/* -------------------------------------------------------------------------- */

export interface AnalyzeInput {
  transcript: string;
  durationSeconds: number;
  inputMode: InputMode;
  question: Pick<Question, "category" | "idealWords" | "targetSeconds">;
}

export function analyzeAnswer(input: AnalyzeInput): Analysis {
  const { transcript, inputMode, question } = input;
  const durationSeconds = Math.max(0, Math.round(input.durationSeconds));
  const wordCount = countWords(transcript);
  const structure = question.category === "behavioral" ? detectStar(transcript) : detectDesign(transcript);
  const fillers = countFillers(transcript);
  const pace = computePace(wordCount, durationSeconds, inputMode);
  const length = checkLength(wordCount, durationSeconds, question, inputMode);
  const ownership = countOwnership(transcript);
  const hasNumbers = /\d/.test(transcript);
  const nonEnglish = isMostlyNonLatin(transcript);
  const prompts = buildPrompts({
    question,
    wordCount,
    durationSeconds,
    structure,
    fillers,
    pace,
    length,
    ownership,
    hasNumbers,
    nonEnglish,
  });
  return { wordCount, durationSeconds, inputMode, structure, fillers, pace, length, ownership, hasNumbers, nonEnglish, prompts };
}

/* -------------------------------------------------------------------------- */
/* Transcript segmentation for highlighting                                   */
/* -------------------------------------------------------------------------- */

export interface Segment {
  text: string;
  filler: boolean;
}

/** Split text into plain and filler segments so the UI and report can highlight fillers. */
export function segmentTranscript(text: string): Segment[] {
  const hits = findFillers(text);
  const out: Segment[] = [];
  let cursor = 0;
  for (const h of hits) {
    if (h.start < cursor) continue;
    if (h.start > cursor) out.push({ text: text.slice(cursor, h.start), filler: false });
    out.push({ text: text.slice(h.start, h.end), filler: true });
    cursor = h.end;
  }
  if (cursor < text.length) out.push({ text: text.slice(cursor), filler: false });
  return out;
}
