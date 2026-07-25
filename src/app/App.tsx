import { useState, useEffect, useRef, useCallback } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { WORDS_BY_LEVEL, LEVEL_CONFIG, shuffle, type Difficulty } from "../data/words";
import { EN_EASY_WORDS, EN_MEDIUM_WORDS, EN_HARD_WORDS, EN_SENTENCES_LIST } from "../data/englishWords";

type Screen =
  | "landing"
  | "home" | "practice" | "result"
  | "wpm-test" | "wpm-result"
  | "custom-setup" | "custom-typing" | "custom-result"
  | "wpm-calc"
  | "en-home" | "en-practice" | "en-result"
  | "en-wpm-test" | "en-wpm-result"
  | "en-custom-setup" | "en-custom-typing" | "en-custom-result"
  | "en-wpm-calc";
type Status = "idle" | "correct" | "wrong";
type WpmPhase = "setup" | "running" | "done";

// ── English word lists ────────────────────────────────────────────────────────
const EN_EASY = shuffle(EN_EASY_WORDS);
const EN_MEDIUM = shuffle(EN_MEDIUM_WORDS);
const EN_HARD = shuffle(EN_HARD_WORDS);
const EN_SENTENCES = shuffle(EN_SENTENCES_LIST);

const EN_WORDS_BY_LEVEL: Record<"easy"|"medium"|"hard"|"sentence", string[]> = {
  easy: EN_EASY, medium: EN_MEDIUM, hard: EN_HARD, sentence: EN_SENTENCES,
};
type EnDifficulty = "easy" | "medium" | "hard" | "sentence";
const EN_LEVEL_CONFIG: Record<EnDifficulty, { label: string; emoji: string; bg: string; color: string; border: string; description: string; dot: string }> = {
  easy:     { label: "Easy",     emoji: "🟢", bg: "from-emerald-900 to-teal-800",   color: "#34d399", border: "rgba(52,211,153,0.3)",  description: "Common everyday words",        dot: "#22c55e" },
  medium:   { label: "Medium",   emoji: "🟡", bg: "from-amber-900 to-orange-800",   color: "#f5a623", border: "rgba(245,166,35,0.3)",   description: "Intermediate vocabulary",      dot: "#eab308" },
  hard:     { label: "Hard",     emoji: "🔴", bg: "from-rose-900 to-pink-800",      color: "#f87171", border: "rgba(248,113,113,0.3)",  description: "Advanced & long words",        dot: "#ef4444" },
  sentence: { label: "Sentence", emoji: "📝", bg: "from-blue-900 to-indigo-800",    color: "#60a5fa", border: "rgba(96,165,250,0.3)",   description: "Short everyday sentences",     dot: "#60a5fa" },
};

const CARD_PALETTES = [
  "from-violet-900 to-indigo-800", "from-rose-900 to-pink-800",
  "from-emerald-900 to-teal-800", "from-blue-900 to-cyan-800",
  "from-fuchsia-900 to-purple-800", "from-amber-900 to-orange-800",
  "from-slate-900 to-gray-800",
];

const STORAGE_KEY = "bangla-typing-progress";
const WPM_STORAGE_KEY = "bangla-wpm-history";
const EN_WPM_STORAGE_KEY = "en-wpm-history";
const WPM_PRESET_DURATIONS = [30, 60, 120];

interface WpmRecord {
  date: number; wpm: number; accuracy: number;
  words: number; chars: number; duration: number;
}

interface CustomResult {
  wpm: number; accuracy: number;
  correctChars: number; totalChars: number;
  wrongWords: number; correctWords: number;
  totalPassageWords: number;
  elapsed: number; typed: string; passage: string;
}

function loadProgress(): Record<Difficulty, { best: number; attempts: number }> {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); }
  catch { return {} as Record<Difficulty, { best: number; attempts: number }>; }
}
function saveProgress(level: Difficulty, score: number, attempts: number) {
  const prev = loadProgress();
  const ex = prev[level] || { best: 0, attempts: 0 };
  prev[level] = { best: Math.max(ex.best, score), attempts: ex.attempts + attempts };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prev));
}
function loadWpmHistory(): WpmRecord[] {
  try { return JSON.parse(localStorage.getItem(WPM_STORAGE_KEY) || "[]"); }
  catch { return []; }
}
function saveWpmRecord(record: WpmRecord) {
  const h = loadWpmHistory(); h.push(record);
  if (h.length > 50) h.shift();
  localStorage.setItem(WPM_STORAGE_KEY, JSON.stringify(h));
}
function loadEnWpmHistory(): WpmRecord[] {
  try { return JSON.parse(localStorage.getItem(EN_WPM_STORAGE_KEY) || "[]"); }
  catch { return []; }
}
function saveEnWpmRecord(record: WpmRecord) {
  const h = loadEnWpmHistory(); h.push(record);
  if (h.length > 50) h.shift();
  localStorage.setItem(EN_WPM_STORAGE_KEY, JSON.stringify(h));
}
function formatTime(s: number) {
  const m = Math.floor(s / 60), sec = s % 60;
  return `${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
}
function formatShortDate(ts: number) {
  const d = new Date(ts); return `${d.getDate()}/${d.getMonth() + 1}`;
}
function fmtElapsed(s: number) {
  const m = Math.floor(s / 60), sec = s % 60;
  return `${m} মিনিট ${sec} সেকেন্ড`;
}
function fmtElapsedEn(s: number) {
  const m = Math.floor(s / 60), sec = s % 60;
  return `${m} min ${sec} sec`;
}

export default function App() {
  // ── Practice ─────────────────────────────────────────────────────────────────
  const [screen, setScreen] = useState<Screen>("landing");

  // ── English practice state ───────────────────────────────────────────────────
  const [enLevel, setEnLevel] = useState<EnDifficulty>("easy");
  const [enQueue, setEnQueue] = useState<string[]>([]);
  const [enIdx, setEnIdx] = useState(0);
  const [enInput, setEnInput] = useState("");
  const [enStatus, setEnStatus] = useState<Status>("idle");
  const [enScore, setEnScore] = useState(0);
  const [enAttempts, setEnAttempts] = useState(0);
  const [enStreak, setEnStreak] = useState(0);
  const [enBestStreak, setEnBestStreak] = useState(0);
  const [enShake, setEnShake] = useState(false);
  const [enPaletteIdx, setEnPaletteIdx] = useState(0);
  const enInputRef = useRef<HTMLInputElement>(null);
  const [level, setLevel] = useState<Difficulty>("easy");
  const [queue, setQueue] = useState<string[]>([]);
  const [idx, setIdx] = useState(0);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [score, setScore] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [shake, setShake] = useState(false);
  const [paletteIdx, setPaletteIdx] = useState(0);
  const [progress, setProgress] = useState(loadProgress());
  const inputRef = useRef<HTMLInputElement>(null);

  // ── WPM test ──────────────────────────────────────────────────────────────────
  const [wpmDuration, setWpmDuration] = useState(60);
  const [wpmCustomStr, setWpmCustomStr] = useState("");
  const [wpmPhase, setWpmPhase] = useState<WpmPhase>("setup");
  const [wpmTimeLeft, setWpmTimeLeft] = useState(60);
  const [wpmPool, setWpmPool] = useState<string[]>([]);
  const [wpmIdx, setWpmIdx] = useState(0);
  const [wpmInput, setWpmInput] = useState("");
  const [wpmLiveWpm, setWpmLiveWpm] = useState(0);
  const [wpmDisplayWords, setWpmDisplayWords] = useState(0);
  const [wpmDisplayChars, setWpmDisplayChars] = useState(0);
  const [wpmInputStatus, setWpmInputStatus] = useState<"idle"|"correct"|"wrong">("idle");
  const [wpmResult, setWpmResult] = useState<WpmRecord | null>(null);
  const [wpmHistory, setWpmHistory] = useState<WpmRecord[]>(loadWpmHistory);
  const wpmInputRef = useRef<HTMLInputElement>(null);
  const wpmTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wpmCorrectCharsRef = useRef(0);
  const wpmCorrectWordsRef = useRef(0);
  const wpmTotalAttemptsRef = useRef(0);
  const wpmElapsedRef = useRef(0);
  const wpmDurationRef = useRef(60);
  const wpmFinishedRef = useRef(false);
  const wpmIsEnRef = useRef(false);
  const [enWpmHistory, setEnWpmHistory] = useState(loadEnWpmHistory);

  // ── Custom text practice ──────────────────────────────────────────────────────
  const [customText, setCustomText] = useState("");
  const [customTextEn, setCustomTextEn] = useState("");
  const [customDurationMins, setCustomDurationMins] = useState(1);
  const [customBg, setCustomBg] = useState("#ffffff");
  const [customDurStr, setCustomDurStr] = useState("1");
  const contrastColor = (hex: string) => {
    const c = hex.replace("#", "");
    const n = c.length === 3 ? c.split("").map(x => x + x).join("") : c;
    const r = parseInt(n.slice(0, 2), 16), g = parseInt(n.slice(2, 4), 16), b = parseInt(n.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? "#16161d" : "#fdf4e3";
  };
  const [customTyped, setCustomTyped] = useState("");
  const [customStarted, setCustomStarted] = useState(false);
  const [customTimeLeft, setCustomTimeLeft] = useState(60);
  const [customElapsed, setCustomElapsed] = useState(0);
  const [customResult, setCustomResult] = useState<CustomResult | null>(null);
  // ── WPM Calculator ───────────────────────────────────────────────────────────
  const [calcText, setCalcText] = useState("");
  const [calcMins, setCalcMins] = useState(1);
  const [calcSecs, setCalcSecs] = useState(0);
  const [calcResult, setCalcResult] = useState<{
    wpmWithSpace: number; wpmWithoutSpace: number;
    charsWithSpace: number; charsWithoutSpace: number; totalWords: number;
  } | null>(null);

  const runCalc = () => {
    const text = calcText;
    if (!text.trim()) return;
    const totalSec = calcMins * 60 + calcSecs;
    if (totalSec <= 0) return;
    const mins = totalSec / 60;
    const charsWithSpace = text.length;
    const charsWithoutSpace = text.replace(/\s/g, "").length;
    const totalWords = text.trim().split(/\s+/).filter(Boolean).length;
    // Standard WPM: 1 word = 5 characters (industry standard)
    setCalcResult({
      wpmWithSpace: Math.round((charsWithSpace / 5 / mins) * 100) / 100,
      wpmWithoutSpace: Math.round((charsWithoutSpace / 5 / mins) * 100) / 100,
      charsWithSpace,
      charsWithoutSpace,
      totalWords,
    });
  };

  const customTextareaRef = useRef<HTMLTextAreaElement>(null);
  const customCursorRef = useRef<HTMLSpanElement>(null);
  const customPassageBoxRef = useRef<HTMLDivElement>(null);
  const [cursorLineTop, setCursorLineTop] = useState(0);
  const [cursorLineH, setCursorLineH] = useState(36);
  const customTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const customFinishedRef = useRef(false);
  const customTypedRef = useRef("");
  const customPassageRef = useRef("");
  const customElapsedRef = useRef(0);
  const customDurationSecRef = useRef(60);
  const customIsEnRef = useRef(false);

  const current = queue[idx] ?? "";
  const levelCfg = LEVEL_CONFIG[level];
  const normalize = (s: string) => s.normalize("NFC").trim();

  // Focus practice input
  useEffect(() => {
    if (screen === "practice") inputRef.current?.focus();
  }, [idx, screen]);

  // Keep WPM input focused
  useEffect(() => {
    if ((screen === "wpm-test" || screen === "en-wpm-test") && wpmPhase === "running") wpmInputRef.current?.focus();
  }, [screen, wpmPhase, wpmIdx]);

  // Measure current line position for highlight
  useEffect(() => {
    if (screen !== "custom-typing" && screen !== "en-custom-typing") return;
    const cursor = customCursorRef.current;
    const box = customPassageBoxRef.current;
    if (!cursor || !box) return;
    const cr = cursor.getBoundingClientRect();
    const br = box.getBoundingClientRect();
    const top = cr.top - br.top + box.scrollTop;
    setCursorLineTop(top);
    setCursorLineH(cr.height || 36);
    // Scroll to keep current line visible
    cursor.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [customTyped.length, screen]);

  // ── WPM timer ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (wpmPhase !== "running") return;
    wpmTimerRef.current = setInterval(() => {
      wpmElapsedRef.current += 1;
      const mins = wpmElapsedRef.current / 60;
      setWpmLiveWpm(mins > 0 ? Math.round((wpmCorrectCharsRef.current / 5) / mins) : 0);
      setWpmTimeLeft(prev => {
        if (prev <= 1) { setTimeout(finishWpm, 0); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => { if (wpmTimerRef.current) clearInterval(wpmTimerRef.current); };
  }, [wpmPhase]); // eslint-disable-line react-hooks/exhaustive-deps

  const finishWpm = useCallback(() => {
    if (wpmFinishedRef.current) return;
    wpmFinishedRef.current = true;
    if (wpmTimerRef.current) clearInterval(wpmTimerRef.current);
    const elapsed = wpmElapsedRef.current;
    const mins = Math.max(elapsed / 60, 0.01);
    const chars = wpmCorrectCharsRef.current;
    const words = wpmCorrectWordsRef.current;
    const totalAttempts = wpmTotalAttemptsRef.current;
    const wpm = Math.round((chars / 5) / mins);
    const accuracy = totalAttempts > 0 ? Math.round((words / totalAttempts) * 100) : 0;
    const record: WpmRecord = { date: Date.now(), wpm, accuracy, words, chars, duration: wpmDurationRef.current };
    if (wpmIsEnRef.current) {
      saveEnWpmRecord(record);
      setWpmResult(record);
      setEnWpmHistory(loadEnWpmHistory());
      setWpmPhase("done");
      setScreen("en-wpm-result");
    } else {
      saveWpmRecord(record);
      setWpmResult(record);
      setWpmHistory(loadWpmHistory());
      setWpmPhase("done");
      setScreen("wpm-result");
    }
  }, []);

  const startWpmTestEn = () => {
    const pool = shuffle([...EN_WORDS_BY_LEVEL.easy, ...EN_WORDS_BY_LEVEL.medium, ...EN_WORDS_BY_LEVEL.hard]);
    wpmDurationRef.current = wpmDuration;
    wpmCorrectCharsRef.current = 0; wpmCorrectWordsRef.current = 0;
    wpmTotalAttemptsRef.current = 0; wpmElapsedRef.current = 0;
    wpmFinishedRef.current = false;
    setWpmPool(pool); setWpmIdx(0); setWpmInput(""); setWpmLiveWpm(0);
    setWpmDisplayWords(0); setWpmDisplayChars(0); setWpmInputStatus("idle");
    setWpmTimeLeft(wpmDuration); setWpmPhase("running");
    wpmIsEnRef.current = true;
    setScreen("en-wpm-test");
  };

  const startWpmTest = () => {
    const pool = shuffle([...WORDS_BY_LEVEL.easy.slice(0, 400), ...WORDS_BY_LEVEL.medium.slice(0, 400)]);
    wpmDurationRef.current = wpmDuration;
    wpmCorrectCharsRef.current = 0; wpmCorrectWordsRef.current = 0;
    wpmTotalAttemptsRef.current = 0; wpmElapsedRef.current = 0;
    wpmFinishedRef.current = false;
    setWpmPool(pool); setWpmIdx(0); setWpmInput(""); setWpmLiveWpm(0);
    setWpmDisplayWords(0); setWpmDisplayChars(0); setWpmInputStatus("idle");
    setWpmTimeLeft(wpmDuration); setWpmPhase("running");
  };

  const handleWpmChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setWpmInput(val);
    const word = wpmPool[wpmIdx] ?? "";
    if (normalize(val) === normalize(word)) {
      wpmCorrectCharsRef.current += word.length;
      wpmCorrectWordsRef.current += 1;
      wpmTotalAttemptsRef.current += 1;
      setWpmDisplayWords(wpmCorrectWordsRef.current);
      setWpmDisplayChars(wpmCorrectCharsRef.current);
      setWpmInputStatus("correct");
      setTimeout(() => { setWpmIdx(i => i + 1); setWpmInput(""); setWpmInputStatus("idle"); }, 300);
    }
  };

  const handleWpmKeyDown = (e: React.KeyboardEvent) => {
    const word = wpmPool[wpmIdx] ?? "";
    if (e.key === "Enter" && wpmInput.length > 0 && normalize(wpmInput) !== normalize(word)) {
      wpmTotalAttemptsRef.current += 1;
      setWpmInputStatus("wrong");
      setTimeout(() => { setWpmInput(""); setWpmInputStatus("idle"); }, 400);
    }
  };

  // ── Custom text practice logic ────────────────────────────────────────────────
  useEffect(() => {
    if (!customStarted || customFinishedRef.current) return;
    customTimerRef.current = setInterval(() => {
      customElapsedRef.current += 1;
      setCustomElapsed(customElapsedRef.current);
      setCustomTimeLeft(prev => {
        if (prev <= 1) { setTimeout(finishCustom, 0); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => { if (customTimerRef.current) clearInterval(customTimerRef.current); };
  }, [customStarted]); // eslint-disable-line react-hooks/exhaustive-deps

  const finishCustom = useCallback(() => {
    if (customFinishedRef.current) return;
    customFinishedRef.current = true;
    if (customTimerRef.current) clearInterval(customTimerRef.current);

    const typed = customTypedRef.current;
    const passage = customPassageRef.current;
    const elapsed = customElapsedRef.current;
    const mins = Math.max(elapsed / 60, 0.01);

    const typedChars = typed.split("");

    const passageWords = passage.trim().split(/\s+/).filter(Boolean);
    const typedWords = typed.trim().split(/\s+/).filter(Boolean);
    let correctWords = 0, wrongWords = 0;
    for (let i = 0; i < typedWords.length; i++) {
      if (i < passageWords.length && typedWords[i] === passageWords[i]) correctWords++;
      else wrongWords++;
    }

    // Accuracy depends ONLY on the final typed text vs the passage, aligned by
    // words. Edits/backspaces during the test do not matter; an extra (double)
    // space counts as one error and does NOT shift the following words.
    let correctChars = 0, countedChars = 0;
    let pw = 0;
    const typedSegs = typed.replace(/\s+$/, "").replace(/[\r\n\t]/g, " ").split(" ");
    for (const seg of typedSegs) {
      if (seg === "") { countedChars++; continue; }
      const target = pw < passageWords.length ? passageWords[pw] : "";
      for (let j = 0; j < seg.length; j++) {
        countedChars++;
        if (j < target.length && seg[j] === target[j]) correctChars++;
      }
      pw++;
    }

    const wpm = Math.round((typed.length / 5) / mins);
    const wpmNoSpace = Math.round((typed.replace(/\s/g, "").length / 5) / mins);
    const accuracy = countedChars > 0 ? Math.round((correctChars / countedChars) * 100) : 0;

    setCustomResult({
      wpm, wpmNoSpace, accuracy, correctChars, totalChars: typedChars.length,
      wrongWords, correctWords, totalPassageWords: passageWords.length,
      elapsed, typed, passage,
    });
    setScreen(customIsEnRef.current ? "en-custom-result" : "custom-result");
  }, []);

  const startCustomTest = () => {
    if (!customText.trim()) return;
    const durationSec = Math.round(Math.min(60, Math.max(0.1, customDurationMins || 0.1)) * 60);
    customPassageRef.current = customText.trim();
    customTypedRef.current = "";
    customElapsedRef.current = 0;
    customDurationSecRef.current = durationSec;
    customFinishedRef.current = false;
    setCustomTyped("");
    setCustomElapsed(0);
    setCustomTimeLeft(durationSec);
    setCustomStarted(false);
    setCustomResult(null);
    setScreen("custom-typing");
    setTimeout(() => customTextareaRef.current?.focus(), 100);
  };

  const startCustomTestEn = () => {
    if (!customTextEn.trim()) return;
    const durationSec = Math.round(Math.min(60, Math.max(0.1, customDurationMins || 0.1)) * 60);
    customPassageRef.current = customTextEn.trim();
    customTypedRef.current = "";
    customElapsedRef.current = 0;
    customDurationSecRef.current = durationSec;
    customFinishedRef.current = false;
    customIsEnRef.current = true;
    setCustomTyped("");
    setCustomElapsed(0);
    setCustomTimeLeft(durationSec);
    setCustomStarted(false);
    setCustomResult(null);
    setScreen("en-custom-typing");
    setTimeout(() => customTextareaRef.current?.focus(), 100);
  };

  const handleCustomType = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    // Prevent typing beyond passage length
    if (val.length > customPassageRef.current.length) return;
    if (!customStarted && val.length > 0) setCustomStarted(true);
    customTypedRef.current = val;
    setCustomTyped(val);
  };

  // ── English practice logic ────────────────────────────────────────────────────
  useEffect(() => {
    if (screen === "en-practice") enInputRef.current?.focus();
  }, [enIdx, screen]);

  // Track whether the shared WPM/custom flows are running in English mode, so
  // results route to the dedicated English screens. Bangla flows are untouched.
  useEffect(() => {
    if (screen === "en-wpm-test") wpmIsEnRef.current = true;
    else if (screen === "wpm-test") wpmIsEnRef.current = false;
    if (screen === "en-custom-setup" || screen === "en-custom-typing") customIsEnRef.current = true;
    else if (screen === "custom-setup" || screen === "custom-typing") customIsEnRef.current = false;
  }, [screen]);

  const enCurrent = enQueue[enIdx] ?? "";

  const startEnLevel = (d: EnDifficulty) => {
    setEnLevel(d);
    setEnQueue(shuffle([...EN_WORDS_BY_LEVEL[d]]));
    setEnIdx(0); setEnInput(""); setEnStatus("idle");
    setEnScore(0); setEnAttempts(0); setEnStreak(0); setEnBestStreak(0); setEnPaletteIdx(0);
    setScreen("en-practice");
  };

  const enAdvance = useCallback(() => {
    if (enIdx + 1 >= enQueue.length) { setScreen("en-result"); return; }
    setEnIdx(i => i + 1); setEnInput(""); setEnStatus("idle");
    setEnPaletteIdx(p => (p + 1) % CARD_PALETTES.length);
  }, [enIdx, enQueue.length]);

  const handleEnChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value; setEnInput(val);
    if (val.trim() === enCurrent) {
      setEnStatus("correct"); setEnScore(s => s + 1); setEnAttempts(a => a + 1);
      const ns = enStreak + 1; setEnStreak(ns); if (ns > enBestStreak) setEnBestStreak(ns);
      setTimeout(enAdvance, 500);
    }
  };

  const handleEnKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && enInput.length > 0 && enInput.trim() !== enCurrent) {
      setEnStatus("wrong"); setEnAttempts(a => a + 1); setEnStreak(0); setEnShake(true);
      setTimeout(() => { setEnShake(false); setEnStatus("idle"); setEnInput(""); }, 500);
    }
    if (e.key === "Tab") { e.preventDefault(); setEnAttempts(a => a + 1); setEnStreak(0); setEnInput(""); setEnStatus("idle"); enAdvance(); }
  };

  const enAccuracy = enAttempts > 0 ? Math.round((enScore / enAttempts) * 100) : 0;

  // ── Practice logic ────────────────────────────────────────────────────────────
  const startLevel = (d: Difficulty) => {
    setLevel(d); setQueue(shuffle(WORDS_BY_LEVEL[d]));
    setIdx(0); setInput(""); setStatus("idle"); setScore(0);
    setAttempts(0); setStreak(0); setBestStreak(0); setPaletteIdx(0);
    setScreen("practice");
  };

  const advance = useCallback(() => {
    if (idx + 1 >= queue.length) {
      saveProgress(level, score + 1, attempts + 1);
      setProgress(loadProgress()); setScreen("result"); return;
    }
    setIdx(i => i + 1); setInput(""); setStatus("idle");
    setPaletteIdx(p => (p + 1) % CARD_PALETTES.length);
  }, [idx, queue.length, level, score, attempts]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value; setInput(val);
    if (normalize(val) === normalize(current)) {
      const ns = streak + 1;
      setStatus("correct"); setScore(s => s + 1); setAttempts(a => a + 1);
      setStreak(ns); if (ns > bestStreak) setBestStreak(ns);
      setTimeout(advance, 600);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && input !== current && input.length > 0) {
      setStatus("wrong"); setAttempts(a => a + 1); setStreak(0); setShake(true);
      setTimeout(() => { setShake(false); setStatus("idle"); setInput(""); }, 550);
    }
    if (e.key === "Tab") { e.preventDefault(); handleSkip(); }
  };

  const handleSkip = () => {
    setAttempts(a => a + 1); setStreak(0); setInput(""); setStatus("idle"); advance();
  };

  const accuracy = attempts > 0 ? Math.round((score / attempts) * 100) : 0;
  const wordProgress = queue.length > 0 ? idx / queue.length : 0;

  // ── LANDING ──────────────────────────────────────────────────────────────────
  if (screen === "landing") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-8 relative overflow-hidden"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', 'Hind Siliguri', sans-serif" }}>
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute top-0 left-1/4 w-96 h-96 rounded-full opacity-[0.04] bg-violet-400 -translate-y-1/2" />
          <div className="absolute bottom-0 right-1/4 w-96 h-96 rounded-full opacity-[0.04] bg-amber-400 translate-y-1/2" />
        </div>
        <div className="relative w-full max-w-3xl">
          <div className="text-center mb-14">
            <div className="inline-flex items-center gap-3 mb-5 px-5 py-2 rounded-full text-xs font-mono"
              style={{ background: "rgba(245,166,35,0.08)", color: "#f5a623", border: "1px solid rgba(245,166,35,0.2)" }}>
              ⌨️ Typing Practice Platform
            </div>
            <h1 className="font-bold leading-tight mb-4"
              style={{ fontSize: "clamp(2.5rem, 7vw, 4.5rem)", color: "#fdf4e3" }}>
              Master Your<br /><span style={{ color: "#f5a623" }}>Typing Speed</span>
            </h1>
            <p className="text-base sm:text-lg max-w-md mx-auto" style={{ color: "#6b5a8a" }}>
              Practice typing in English or Bengali — improve accuracy, speed, and confidence
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <button onClick={() => setScreen("en-home")}
              className="group rounded-3xl p-8 text-left transition-all duration-300 hover:scale-[1.03] active:scale-[0.97] relative overflow-hidden"
              style={{ background: "linear-gradient(135deg, #0f172a, #1e293b)", border: "1.5px solid rgba(96,165,250,0.3)", boxShadow: "0 8px 40px rgba(96,165,250,0.08)" }}>
              <div className="absolute top-0 right-0 w-48 h-48 rounded-full opacity-[0.05] bg-blue-400 translate-x-16 -translate-y-16 transition-all duration-300 group-hover:opacity-[0.1]" />
              <div className="text-5xl mb-5">🇬🇧</div>
              <div className="text-2xl font-bold mb-2" style={{ color: "#60a5fa" }}>English Typing</div>
              <div className="text-sm mb-5" style={{ color: "#475569" }}>Practice with common English words across easy, medium, and hard levels</div>
              <div className="inline-flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-xl"
                style={{ background: "rgba(96,165,250,0.1)", color: "#60a5fa", border: "1px solid rgba(96,165,250,0.2)" }}>
                Start Practicing <span>→</span>
              </div>
              <div className="absolute bottom-4 right-5 font-mono font-bold opacity-[0.06] select-none"
                style={{ fontSize: "5rem", color: "#60a5fa", lineHeight: 1 }}>Aa</div>
            </button>
            <button onClick={() => setScreen("home")}
              className="group rounded-3xl p-8 text-left transition-all duration-300 hover:scale-[1.03] active:scale-[0.97] relative overflow-hidden"
              style={{ background: "linear-gradient(135deg, #1a0d3a, #2d1a5a)", border: "1.5px solid rgba(245,166,35,0.3)", boxShadow: "0 8px 40px rgba(245,166,35,0.08)" }}>
              <div className="absolute top-0 right-0 w-48 h-48 rounded-full opacity-[0.05] bg-amber-400 translate-x-16 -translate-y-16 transition-all duration-300 group-hover:opacity-[0.1]" />
              <div className="text-5xl mb-5">🇧🇩</div>
              <div className="text-2xl font-bold mb-2" style={{ color: "#f5a623", fontFamily: "'Hind Siliguri', sans-serif" }}>বাংলা টাইপিং</div>
              <div className="text-sm mb-5" style={{ color: "#4a3860" }}>সহজ থেকে কঠিন — বাংলা শব্দ, বাক্য ও কাস্টম প্যাসেজ অনুশীলন করুন</div>
              <div className="inline-flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-xl"
                style={{ background: "rgba(245,166,35,0.1)", color: "#f5a623", border: "1px solid rgba(245,166,35,0.2)" }}>
                শুরু করুন <span>→</span>
              </div>
              <div className="absolute bottom-3 right-4 font-bold opacity-[0.06] select-none"
                style={{ fontSize: "4.5rem", color: "#f5a623", lineHeight: 1, fontFamily: "'Hind Siliguri', sans-serif" }}>অআ</div>
            </button>
          </div>
          <p className="text-center text-xs mt-8" style={{ color: "#2d2040" }}>
            Bijoy Ekattor · Avro · Standard English keyboard supported
          </p>
        </div>
      </div>
    );
  }

  // ── EN-HOME ──────────────────────────────────────────────────────────────────
  if (screen === "en-home") {
    return (
      <div className="min-h-screen flex flex-col items-center p-4 sm:p-6 pt-6"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', sans-serif" }}>
        <div className="w-full max-w-2xl">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <button onClick={() => setScreen("landing")}
              className="text-sm px-3 py-1.5 rounded-lg transition-all hover:opacity-70"
              style={{ color: "#64748b", background: "rgba(15,23,42,0.6)" }}>← Back</button>
            <div className="text-center">
              <div className="text-3xl mb-0.5">🇬🇧</div>
              <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: "#60a5fa" }}>English Typing</h1>
            </div>
            <div className="w-16" />
          </div>

          {/* ── 3 Tools at top ── */}
          <div className="flex flex-col gap-3 mb-6">
            <button onClick={() => { setWpmPhase("setup"); setWpmTimeLeft(wpmDuration); wpmIsEnRef.current = true; setScreen("en-wpm-test"); }}
              className="w-full rounded-2xl p-4 sm:p-5 flex items-center gap-4 transition-all duration-200 hover:scale-[1.01] active:scale-[0.98]"
              style={{ background: "linear-gradient(135deg, #0d1e36, #0a1628)", border: "1.5px solid rgba(99,179,237,0.3)" }}>
              <div className="flex-shrink-0 w-11 h-11 rounded-xl flex items-center justify-center text-xl"
                style={{ background: "rgba(99,179,237,0.15)" }}>⚡</div>
              <div className="flex-1 min-w-0 text-left">
                <div className="font-bold text-sm sm:text-base mb-0.5" style={{ color: "#63b3ed" }}>WPM Speed Test</div>
                <div className="text-xs" style={{ color: "#334d66" }}>Real-time WPM · Progress graph · Timed challenge</div>
              </div>
              <div className="text-xs font-semibold px-3 py-1.5 rounded-lg flex-shrink-0"
                style={{ background: "rgba(99,179,237,0.1)", color: "#63b3ed", border: "1px solid rgba(99,179,237,0.25)" }}>Start →</div>
            </button>

            <button onClick={() => setScreen("en-custom-setup")}
              className="w-full rounded-2xl p-4 sm:p-5 flex items-center gap-4 transition-all duration-200 hover:scale-[1.01] active:scale-[0.98]"
              style={{ background: "linear-gradient(135deg, #0a2218, #071810)", border: "1.5px solid rgba(52,211,153,0.3)" }}>
              <div className="flex-shrink-0 w-11 h-11 rounded-xl flex items-center justify-center text-xl"
                style={{ background: "rgba(52,211,153,0.15)" }}>📝</div>
              <div className="flex-1 min-w-0 text-left">
                <div className="font-bold text-sm sm:text-base mb-0.5" style={{ color: "#34d399" }}>Custom Text Practice</div>
                <div className="text-xs" style={{ color: "#1a4a32" }}>Paste your passage · Set time · See accuracy &amp; errors</div>
              </div>
              <div className="text-xs font-semibold px-3 py-1.5 rounded-lg flex-shrink-0"
                style={{ background: "rgba(52,211,153,0.1)", color: "#34d399", border: "1px solid rgba(52,211,153,0.25)" }}>Start →</div>
            </button>

            <button onClick={() => { setCalcResult(null); setScreen("en-wpm-calc"); }}
              className="w-full rounded-2xl p-4 sm:p-5 flex items-center gap-4 transition-all duration-200 hover:scale-[1.01] active:scale-[0.98]"
              style={{ background: "linear-gradient(135deg, #130e28, #0e0a1e)", border: "1.5px solid rgba(167,139,250,0.25)" }}>
              <div className="flex-shrink-0 w-11 h-11 rounded-xl flex items-center justify-center text-xl"
                style={{ background: "rgba(167,139,250,0.15)" }}>🧮</div>
              <div className="flex-1 min-w-0 text-left">
                <div className="font-bold text-sm sm:text-base mb-0.5" style={{ color: "#a78bfa" }}>WPM Calculator</div>
                <div className="text-xs" style={{ color: "#2d1e56" }}>Paste text &amp; set time — calculate WPM, chars, word count</div>
              </div>
              <div className="text-xs font-semibold px-3 py-1.5 rounded-lg flex-shrink-0"
                style={{ background: "rgba(167,139,250,0.1)", color: "#a78bfa", border: "1px solid rgba(167,139,250,0.2)" }}>Calculate →</div>
            </button>
          </div>

          {/* ── Word Practice label ── */}
          <p className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: "#94a3b8" }}>Word Practice</p>

          {/* ── Easy / Medium / Hard — 3 column grid ── */}
          <div className="grid grid-cols-3 gap-3 mb-3">
            {(["easy", "medium", "hard"] as EnDifficulty[]).map(d => {
              const cfg = EN_LEVEL_CONFIG[d];
              return (
                <button key={d} onClick={() => startEnLevel(d)}
                  className={`rounded-2xl p-4 text-left transition-all duration-200 hover:scale-[1.03] active:scale-[0.97] bg-gradient-to-br ${cfg.bg} flex flex-col`}
                  style={{ border: `1.5px solid ${cfg.border}`, minHeight: "130px" }}>
                  <div className="w-5 h-5 rounded-full mb-3 flex-shrink-0"
                    style={{ background: cfg.dot, boxShadow: `0 0 8px ${cfg.dot}88` }} />
                  <div className="font-bold text-base mb-1" style={{ color: cfg.color }}>{cfg.label}</div>
                  <div className="text-[13px] leading-snug mb-auto font-medium" style={{ color: "rgba(255,255,255,0.88)" }}>{cfg.description}</div>
                  <div className="text-xs font-mono font-semibold mt-2 inline-block self-start px-2 py-0.5 rounded-md" style={{ color: cfg.color, background: "rgba(0,0,0,0.3)" }}>
                    {EN_WORDS_BY_LEVEL[d].length}+ words
                  </div>
                </button>
              );
            })}
          </div>

          {/* ── Sentence section ── */}
          <button onClick={() => startEnLevel("sentence")}
            className="w-full rounded-2xl p-5 flex items-center gap-4 transition-all duration-200 hover:scale-[1.01] active:scale-[0.98] bg-gradient-to-br from-blue-900 to-indigo-800"
            style={{ border: "1.5px solid rgba(96,165,250,0.3)" }}>
            <div className="flex-shrink-0 w-11 h-11 rounded-xl flex items-center justify-center text-xl"
              style={{ background: "rgba(96,165,250,0.15)" }}>📄</div>
            <div className="flex-1 min-w-0 text-left">
              <div className="font-bold text-base mb-0.5" style={{ color: "#60a5fa" }}>Sentence</div>
              <div className="text-[13px] font-medium" style={{ color: "rgba(255,255,255,0.88)" }}>Short everyday English sentences</div>
            </div>
            <div className="text-xs font-mono font-semibold px-2.5 py-1 rounded-md flex-shrink-0" style={{ color: "#93c5fd", background: "rgba(0,0,0,0.3)" }}>
              {EN_WORDS_BY_LEVEL.sentence.length}+ sentences
            </div>
          </button>
        </div>
      </div>
    );
  }

  // ── EN-RESULT ────────────────────────────────────────────────────────────────
  if (screen === "en-result") {
    return (
      <div className="min-h-screen flex items-center justify-center p-4"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', sans-serif" }}>
        <div className="w-full max-w-md text-center">
          <div className="rounded-3xl p-10"
            style={{ background: "linear-gradient(135deg, #0f172a, #1e293b)", border: "1.5px solid rgba(96,165,250,0.3)" }}>
            <div className="text-6xl mb-4">{enAccuracy >= 80 ? "🏆" : enAccuracy >= 50 ? "👏" : "💪"}</div>
            <h2 className="text-3xl font-bold mb-1" style={{ color: "#60a5fa" }}>Well Done!</h2>
            <p className="mb-6" style={{ color: "#475569" }}>{EN_LEVEL_CONFIG[enLevel].label} level complete</p>
            <div className="grid grid-cols-3 gap-3 mb-8">
              <Stat label="Correct" value={enScore} color="#34d399" />
              <Stat label="Accuracy" value={`${enAccuracy}%`} color="#60a5fa" />
              <Stat label="Best Streak" value={enBestStreak} color="#a78bfa" />
            </div>
            <div className="flex gap-3">
              <button onClick={() => startEnLevel(enLevel)}
                className="flex-1 py-3.5 rounded-xl font-bold transition-all hover:opacity-90 active:scale-95"
                style={{ background: "#60a5fa", color: "#0a0f1a" }}>Play Again</button>
              <button onClick={() => setScreen("en-home")}
                className="flex-1 py-3.5 rounded-xl font-bold transition-all hover:opacity-80 active:scale-95"
                style={{ background: "rgba(15,23,42,0.8)", color: "#94a3b8", border: "1px solid rgba(96,165,250,0.2)" }}>Home</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── EN-PRACTICE ──────────────────────────────────────────────────────────────
  if (screen === "en-practice") {
    const enCfg = EN_LEVEL_CONFIG[enLevel];
    const enProgress = enQueue.length > 0 ? enIdx / enQueue.length : 0;
    return (
      <div className="min-h-screen flex flex-col items-center p-4 sm:p-6"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', sans-serif" }}>
        <div className="w-full max-w-lg mt-3 mb-5">
          <div className="flex items-center justify-between mb-3">
            <button onClick={() => setScreen("en-home")}
              className="text-sm px-3 py-1 rounded-lg transition-all hover:opacity-70"
              style={{ color: "#64748b", background: "rgba(15,23,42,0.7)" }}>← Home</button>
            <div className="text-sm font-semibold px-3 py-1 rounded-full"
              style={{ color: enCfg.color, background: "rgba(0,0,0,0.3)", border: `1px solid ${enCfg.border}` }}>
              {enCfg.emoji} {enCfg.label}
            </div>
            <div className="flex gap-3 text-sm">
              <span style={{ color: "#34d399" }}>✓ {enScore}</span>
              {enStreak >= 2 && <span style={{ color: "#f97316" }}>🔥 {enStreak}</span>}
              <span style={{ color: "#475569" }}>{enIdx + 1}/{enQueue.length}</span>
            </div>
          </div>
          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.05)" }}>
            <div className="h-full rounded-full transition-all duration-500"
              style={{ width: `${enProgress * 100}%`, background: `linear-gradient(90deg, ${enCfg.color}, #60a5fa)` }} />
          </div>
        </div>
        <div className={`w-full max-w-lg rounded-3xl mb-5 overflow-hidden transition-all duration-200 ${enShake ? "animate-shake" : ""}`}
          style={{ border: `2px solid ${enStatus === "correct" ? "#34d399" : enStatus === "wrong" ? "#f87171" : "rgba(96,165,250,0.15)"}`, boxShadow: enStatus === "correct" ? "0 0 40px rgba(52,211,153,0.2)" : enStatus === "wrong" ? "0 0 40px rgba(248,113,113,0.2)" : "0 8px 60px rgba(0,0,0,0.5)" }}>
          <div className={`bg-gradient-to-br ${CARD_PALETTES[enPaletteIdx]} relative flex flex-col items-center justify-center ${enLevel === "sentence" ? "py-8 px-6" : "py-16 px-8"}`}>
            <div className="absolute top-0 right-0 w-48 h-48 rounded-full opacity-[0.07] bg-white translate-x-16 -translate-y-16 pointer-events-none" />
            <div className="absolute top-4 right-5 text-2xl">{enStatus === "correct" && "✅"}{enStatus === "wrong" && "❌"}</div>
            <div className="absolute top-4 left-5 text-xs font-mono px-2 py-0.5 rounded-full"
              style={{ background: "rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.4)" }}>#{enIdx + 1}</div>
            {enLevel === "sentence" ? (
              <div className="w-full mt-6">
                <p className="text-center leading-relaxed text-lg sm:text-2xl font-medium select-none mb-4"
                  style={{ color: "#fdf4e3" }}>{enCurrent}</p>
                <div className="flex flex-wrap gap-1 justify-center">
                  {enCurrent.split("").map((ch, i) => (
                    <div key={i} className="w-1.5 h-1.5 rounded-full transition-all duration-100"
                      style={{ background: (enInput[i] || "") === ch ? "#34d399" : enInput[i] !== undefined ? "#f87171" : "rgba(255,255,255,0.15)" }} />
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="font-bold text-center select-none w-full px-2 break-words mb-4"
                  style={{ color: "#fdf4e3", fontSize: enCurrent.length <= 8 ? "clamp(3rem, 11vw, 6rem)" : enCurrent.length <= 14 ? "clamp(2.2rem, 7.5vw, 3.8rem)" : "clamp(1.6rem, 5vw, 2.6rem)" }}>
                  {enCurrent}
                </div>
                <div className="flex flex-wrap gap-1.5 justify-center">
                  {enCurrent.split("").map((ch, i) => (
                    <div key={i} className="w-2 h-2 rounded-full transition-all duration-150"
                      style={{ background: (enInput[i] || "") === ch ? "#34d399" : enInput[i] !== undefined ? "#f87171" : "rgba(255,255,255,0.15)", transform: (enInput[i] || "") === ch ? "scale(1.3)" : "scale(1)" }} />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
        <div className="w-full max-w-lg mb-4">
          <input ref={enInputRef} value={enInput} onChange={handleEnChange} onKeyDown={handleEnKeyDown}
            disabled={enStatus === "correct"} placeholder={enLevel === "sentence" ? "Type the sentence..." : "Type here..."}
            autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
            className="w-full outline-none transition-all duration-200"
            style={{
              padding: enLevel === "sentence" ? "1rem 1.25rem" : "1.25rem 1.5rem",
              fontSize: enLevel === "sentence" ? "1.2rem" : "2.125rem",
              textAlign: enLevel === "sentence" ? "left" : "center",
              borderRadius: "1rem",
              background: "rgba(15,23,42,0.8)",
              border: `2px solid ${enStatus === "correct" ? "#34d399" : enStatus === "wrong" ? "#f87171" : enInput.length > 0 ? "rgba(96,165,250,0.45)" : "rgba(96,165,250,0.12)"}`,
              color: enStatus === "correct" ? "#34d399" : enStatus === "wrong" ? "#f87171" : "#f1f5f9",
              caretColor: "#60a5fa",
            }} />
        </div>
        <div className="w-full max-w-lg flex gap-3 mb-6">
          <button onClick={() => { setEnAttempts(a => a + 1); setEnStreak(0); setEnInput(""); setEnStatus("idle"); enAdvance(); }}
            className="flex-1 py-3 rounded-xl text-sm font-medium transition-all hover:opacity-70 active:scale-95"
            style={{ background: "rgba(15,23,42,0.6)", color: "#64748b", border: "1px solid rgba(96,165,250,0.1)" }}>Skip (Tab)</button>
          <button onClick={() => setScreen("en-home")}
            className="px-5 py-3 rounded-xl text-sm font-medium transition-all hover:opacity-70 active:scale-95"
            style={{ background: "rgba(15,23,42,0.6)", color: "#64748b", border: "1px solid rgba(96,165,250,0.1)" }}>Quit</button>
        </div>
        <div className="w-full max-w-lg grid grid-cols-3 gap-3">
          <Stat label="Correct" value={enScore} color="#34d399" />
          <Stat label="Accuracy" value={enAttempts > 0 ? `${enAccuracy}%` : "—"} color="#60a5fa" />
          <Stat label="Best Streak" value={enBestStreak || "—"} color="#a78bfa" />
        </div>
        <style>{`
          @keyframes shake { 0%,100%{transform:translateX(0)} 20%{transform:translateX(-10px)} 40%{transform:translateX(10px)} 60%{transform:translateX(-7px)} 80%{transform:translateX(7px)} }
          .animate-shake { animation: shake 0.5s ease-in-out; }
          input::placeholder { color: rgba(100,116,139,0.5); }
        `}</style>
      </div>
    );
  }

  // ── EN WPM TEST ───────────────────────────────────────────────────────────────
  if (screen === "en-wpm-test") {
    const wpmCurrent = wpmPool[wpmIdx] ?? "";
    const wpmUpcoming = wpmPool.slice(wpmIdx + 1, wpmIdx + 4);
    const wpmAccuracy = wpmTotalAttemptsRef.current > 0
      ? Math.round((wpmCorrectWordsRef.current / wpmTotalAttemptsRef.current) * 100) : 0;
    const timerPercent = (wpmTimeLeft / wpmDuration) * 100;
    const timerColor = wpmTimeLeft <= 10 ? "#e8473f" : wpmTimeLeft <= 20 ? "#f97316" : "#34d399";

    return (
      <div className="min-h-screen flex flex-col items-center p-4 sm:p-6"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', sans-serif" }}>
        <div className="w-full max-w-lg mt-3 mb-5">
          <div className="flex items-center justify-between mb-3">
            <button onClick={() => { if (wpmTimerRef.current) clearInterval(wpmTimerRef.current); setScreen("en-home"); setWpmPhase("setup"); }}
              className="text-sm px-3 py-1 rounded-lg transition-all hover:opacity-70"
              style={{ color: "#a89bc2", background: "rgba(45,26,90,0.5)" }}>← Home</button>
            <div className="text-sm font-semibold px-3 py-1 rounded-full"
              style={{ color: "#f5a623", background: "rgba(0,0,0,0.3)", border: "1px solid rgba(245,166,35,0.3)" }}>⚡ WPM Test</div>
            <div style={{ width: "60px" }} />
          </div>
        </div>

        <div className="w-full max-w-lg">
          {wpmPhase === "setup" && (
            <div className="rounded-3xl p-10 text-center"
              style={{ background: "linear-gradient(135deg, #1a0d3a, #2d1a5a)", border: "1.5px solid rgba(245,166,35,0.25)" }}>
              <div className="text-5xl mb-4">⚡</div>
              <h2 className="text-2xl font-bold mb-2" style={{ color: "#f5a623" }}>WPM Test</h2>
              <p className="text-sm mb-8" style={{ color: "#a89bc2" }}>Type as many words as you can in the set time — your standard WPM will be measured</p>
              <div className="mb-8">
                <p className="text-xs mb-3" style={{ color: "#a89bc2" }}>Choose duration</p>
                <div className="flex gap-3 justify-center mb-3">
                  {WPM_PRESET_DURATIONS.map(d => (
                    <button key={d} onClick={() => { setWpmDuration(d); setWpmCustomStr(""); }}
                      className="px-6 py-3 rounded-xl font-bold text-sm transition-all hover:scale-105 active:scale-95"
                      style={wpmDuration === d && !wpmCustomStr ? { background: "#f5a623", color: "#12082a" } : { background: "rgba(45,26,90,0.8)", color: "#a89bc2", border: "1px solid rgba(245,166,35,0.2)" }}>
                      {d}s
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 justify-center">
                  <span className="text-xs" style={{ color: "#6b5a8a" }}>or custom:</span>
                  <div className="relative flex items-center">
                    <input type="text" inputMode="decimal"
                      value={wpmCustomStr}
                      placeholder="e.g. 1.5"
                      onChange={e => { const raw = e.target.value; if (!/^\d{0,3}(\.\d{0,2})?$/.test(raw)) return; setWpmCustomStr(raw); const m = parseFloat(raw); if (!isNaN(m) && m >= 0.1 && m <= 60) setWpmDuration(Math.round(m * 60)); }}
                      className="py-2 pl-3 pr-14 rounded-xl text-sm outline-none w-36"
                      style={{ background: "rgba(45,26,90,0.8)", border: `1.5px solid ${wpmCustomStr ? "#f5a623" : "rgba(245,166,35,0.2)"}`, color: "#fdf4e3", caretColor: "#f5a623" }} />
                    <span className="absolute right-3 text-xs pointer-events-none" style={{ color: "#6b5a8a" }}>min</span>
                  </div>
                  {wpmCustomStr && <span className="text-xs" style={{ color: "#f5a623" }}>= {wpmDuration}s</span>}
                </div>
              </div>
              <button onClick={startWpmTestEn}
                className="w-full py-4 rounded-2xl text-lg font-bold transition-all hover:opacity-90 hover:scale-[1.02] active:scale-[0.98]"
                style={{ background: "#f5a623", color: "#12082a" }}>Start →</button>
              {enWpmHistory.length > 0 && (
                <div className="mt-6 pt-5" style={{ borderTop: "1px solid rgba(245,166,35,0.1)" }}>
                  <p className="text-xs mb-2" style={{ color: "#a89bc2" }}>Your best score</p>
                  <div className="text-2xl font-bold" style={{ color: "#f5a623" }}>{Math.max(...enWpmHistory.map(r => r.wpm))} WPM</div>
                  <div className="text-xs mt-1" style={{ color: "#6b5a8a" }}>{enWpmHistory.length} sessions completed</div>
                </div>
              )}
            </div>
          )}

          {wpmPhase === "running" && (
            <>
              <div className="flex items-center justify-between mb-4">
                <div className="text-center">
                  <div className="font-bold font-mono text-4xl leading-none" style={{ color: timerColor, transition: "color 0.5s" }}>{formatTime(wpmTimeLeft)}</div>
                  <div className="text-xs mt-1" style={{ color: "#a89bc2" }}>Time left</div>
                </div>
                <div className="text-center">
                  <div className="font-bold text-4xl leading-none" style={{ color: "#f5a623" }}>{wpmLiveWpm}</div>
                  <div className="text-xs mt-1" style={{ color: "#a89bc2" }}>WPM</div>
                </div>
                <div className="text-center">
                  <div className="font-bold text-2xl leading-none" style={{ color: "#34d399" }}>{wpmDisplayWords}</div>
                  <div className="text-xs mt-1" style={{ color: "#a89bc2" }}>Words</div>
                </div>
              </div>
              <div className="h-1.5 rounded-full overflow-hidden mb-5" style={{ background: "rgba(255,255,255,0.07)" }}>
                <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${timerPercent}%`, background: `linear-gradient(90deg, ${timerColor}, ${timerColor}88)` }} />
              </div>
              <div className="w-full rounded-3xl mb-4 overflow-hidden"
                style={{ border: `2px solid ${wpmInputStatus === "correct" ? "#34d399" : wpmInputStatus === "wrong" ? "#e8473f" : "rgba(245,166,35,0.2)"}`, boxShadow: "0 8px 40px rgba(0,0,0,0.4)", transition: "border-color 0.2s" }}>
                <div className="relative flex flex-col items-center justify-center py-14 px-8"
                  style={{ background: "linear-gradient(135deg, #2d1a5a, #1a0d3a)" }}>
                  <div className="absolute top-0 right-0 w-40 h-40 rounded-full opacity-[0.06] bg-white translate-x-12 -translate-y-12 pointer-events-none" />
                  <div className="font-bold text-center leading-snug select-none w-full px-2 break-words"
                    style={{ color: wpmInputStatus === "correct" ? "#34d399" : wpmInputStatus === "wrong" ? "#e8473f" : "#fdf4e3", fontSize: wpmCurrent.length <= 6 ? "clamp(2.5rem, 9vw, 5rem)" : wpmCurrent.length <= 12 ? "clamp(2rem, 7vw, 3.5rem)" : "clamp(1.4rem, 5vw, 2.5rem)", transition: "color 0.2s" }}>
                    {wpmCurrent}
                  </div>
                  {wpmUpcoming.length > 0 && (
                    <div className="flex flex-wrap gap-3 mt-5 justify-center">
                      {wpmUpcoming.map((w, i) => (
                        <span key={i} className="text-sm px-2 py-0.5 rounded-lg"
                          style={{ color: `rgba(168,155,194,${0.6 - i * 0.15})`, background: "rgba(255,255,255,0.04)" }}>{w}</span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="mb-4">
                <input ref={wpmInputRef} value={wpmInput} onChange={handleWpmChange} onKeyDown={handleWpmKeyDown}
                  disabled={wpmInputStatus === "correct"} placeholder="Type here..."
                  autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
                  className="w-full py-5 px-6 rounded-2xl text-3xl text-center outline-none transition-all duration-200"
                  style={{ background: "rgba(45,26,90,0.8)", border: `2px solid ${wpmInputStatus === "correct" ? "#34d399" : wpmInputStatus === "wrong" ? "#e8473f" : wpmInput.length > 0 ? "rgba(245,166,35,0.45)" : "rgba(245,166,35,0.12)"}`, color: wpmInputStatus === "correct" ? "#34d399" : wpmInputStatus === "wrong" ? "#e8473f" : "#fdf4e3", caretColor: "#f5a623" }} />
              </div>
              <div className="text-center text-xs" style={{ color: "#6b5a8a" }}>
                Accuracy: {wpmTotalAttemptsRef.current > 0 ? `${wpmAccuracy}%` : "—"}&nbsp;·&nbsp;{wpmDisplayChars} chars&nbsp;·&nbsp;Enter → counts as wrong
              </div>
            </>
          )}
        </div>
        <style>{`input::placeholder { color: rgba(168,155,194,0.45); }`}</style>
      </div>
    );
  }

  // ── EN WPM RESULT ─────────────────────────────────────────────────────────────
  if (screen === "en-wpm-result" && wpmResult) {
    const chartData = enWpmHistory.slice(-20).map((r, i) => ({
      session: i + 1, wpm: r.wpm, date: formatShortDate(r.date),
    }));
    const maxWpm = Math.max(...chartData.map(d => d.wpm), 10);
    const avgWpm = chartData.length > 1
      ? Math.round(chartData.slice(0, -1).reduce((s, d) => s + d.wpm, 0) / (chartData.length - 1))
      : 0;

    return (
      <div className="min-h-screen flex flex-col items-center p-4 sm:p-6"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', sans-serif" }}>
        <div className="w-full max-w-lg mt-4">
          <div className="rounded-3xl p-8 mb-5 text-center"
            style={{ background: "linear-gradient(135deg, #1a0d3a, #2d1a5a)", border: "1.5px solid rgba(245,166,35,0.3)" }}>
            <div className="text-5xl mb-3">{wpmResult.wpm >= 50 ? "🚀" : wpmResult.wpm >= 30 ? "⚡" : "💪"}</div>
            <div className="font-bold mb-0.5 leading-none"
              style={{ fontSize: "clamp(3.5rem, 14vw, 6rem)", color: "#f5a623" }}>{wpmResult.wpm}</div>
            <div className="text-sm mb-5" style={{ color: "#a89bc2" }}>
              Standard WPM · {wpmResult.duration}s test
            </div>
            <div className="grid grid-cols-3 gap-3 mb-6">
              <Stat label="Words" value={wpmResult.words} color="#34d399" />
              <Stat label="Accuracy" value={`${wpmResult.accuracy}%`} color="#f5a623" />
              <Stat label="Chars" value={wpmResult.chars} color="#a78bfa" />
            </div>
            <div className="flex gap-3">
              <button onClick={() => { setScreen("en-wpm-test"); setWpmPhase("setup"); setWpmTimeLeft(wpmDuration); }}
                className="flex-1 py-3.5 rounded-xl font-bold transition-all hover:opacity-90 active:scale-95"
                style={{ background: "#f5a623", color: "#12082a" }}>Try Again</button>
              <button onClick={() => setScreen("en-home")}
                className="flex-1 py-3.5 rounded-xl font-bold transition-all hover:opacity-80 active:scale-95"
                style={{ background: "rgba(45,26,90,0.8)", color: "#fdf4e3", border: "1px solid rgba(245,166,35,0.2)" }}>Home</button>
            </div>
          </div>
          <div className="rounded-3xl p-6"
            style={{ background: "rgba(26,13,58,0.8)", border: "1.5px solid rgba(245,166,35,0.12)" }}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base" style={{ color: "#fdf4e3" }}>📈 Progress Graph</h3>
              <span className="text-xs" style={{ color: "#a89bc2" }}>Last {chartData.length} sessions</span>
            </div>
            {chartData.length < 2 ? (
              <div className="py-12 text-center rounded-xl text-sm"
                style={{ background: "rgba(45,26,90,0.4)", color: "#a89bc2" }}>
                Take more tests — at least 2 sessions are needed to show the graph
              </div>
            ) : (
              <>
                {avgWpm > 0 && (
                  <div className="flex gap-4 mb-4 text-xs" style={{ color: "#a89bc2" }}>
                    <span>Avg WPM: <strong style={{ color: "#f5a623" }}>{avgWpm}</strong></span>
                    <span>Best: <strong style={{ color: "#34d399" }}>{Math.max(...chartData.map(d => d.wpm))}</strong></span>
                  </div>
                )}
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="date" tick={{ fill: "#6b5a8a", fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, Math.ceil(maxWpm * 1.2)]} tick={{ fill: "#6b5a8a", fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ background: "#1a0d3a", border: "1px solid rgba(245,166,35,0.3)", borderRadius: "10px", color: "#fdf4e3", fontSize: "12px" }}
                      formatter={(v: number) => [`${v} WPM`, "Speed"]}
                      labelFormatter={(l) => `Date: ${l}`}
                    />
                    <Line type="monotone" dataKey="wpm" stroke="#f5a623" strokeWidth={2}
                      dot={(props) => {
                        const { cx, cy, index } = props;
                        const isLast = index === chartData.length - 1;
                        return <circle key={`dot-${index}`} cx={cx} cy={cy} r={isLast ? 6 : 3}
                          fill={isLast ? "#f5a623" : "#2d1a5a"} stroke="#f5a623" strokeWidth={isLast ? 3 : 1.5} />;
                      }}
                      activeDot={{ r: 6, fill: "#f5a623" }} />
                  </LineChart>
                </ResponsiveContainer>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── EN CUSTOM SETUP ────────────────────────────────────────────────────────
  if (screen === "en-custom-setup") {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-8"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', sans-serif" }}
      >
        <div className="w-full max-w-xl">
          <button
            onClick={() => setScreen("en-home")}
            className="text-sm px-3 py-1.5 rounded-lg mb-6 transition-all hover:opacity-70"
            style={{ color: "#a89bc2", background: "rgba(45,26,90,0.5)" }}
          >
            ← Home
          </button>

          <div
            className="rounded-3xl p-8"
            style={{ background: "rgba(26,13,58,0.9)", border: "1.5px solid rgba(52,211,153,0.25)" }}
          >
            <div className="text-4xl mb-3 text-center">📝</div>
            <h2 className="text-2xl font-bold text-center mb-1" style={{ color: "#34d399" }}>
              Custom Text Practice
            </h2>
            <p className="text-sm text-center mb-7" style={{ color: "#a89bc2" }}>
              Paste a passage and take the test
            </p>

            <textarea
              value={customTextEn}
              onChange={e => setCustomTextEn(e.target.value)}
              placeholder="Paste your custom text here..."
              rows={6}
              className="w-full rounded-2xl p-4 text-base outline-none resize-none mb-5"
              style={{
                background: customBg,
                border: `2px solid ${customTextEn.trim() ? "rgba(52,211,153,0.35)" : "rgba(255,255,255,0.07)"}`,
                color: contrastColor(customBg),
                fontSize: "1rem",
                lineHeight: "1.8",
                caretColor: contrastColor(customBg),
              }}
            />

            {customTextEn.trim() && (
              <div className="text-xs mb-4 text-center" style={{ color: "#6b5a8a" }}>
                {customTextEn.trim().split(/\s+/).filter(Boolean).length} words · {customTextEn.trim().length} chars
              </div>
            )}

            <div className="flex items-center justify-center gap-3 mb-4">
              <label className="text-sm font-semibold" style={{ color: "#a89bc2" }}>Time:</label>
              <input
                type="text"
                inputMode="decimal"
                value={customDurStr}
                onChange={e => {
                  const raw = e.target.value;
                  if (!/^\d{0,3}(\.\d{0,2})?$/.test(raw)) return;
                  setCustomDurStr(raw);
                  const v = parseFloat(raw);
                  if (!isNaN(v)) setCustomDurationMins(v);
                }}
                placeholder="1"
                className="py-2 px-3 rounded-xl text-center text-base font-bold outline-none w-24"
                style={{
                  background: "rgba(45,26,90,0.8)",
                  border: "1.5px solid rgba(52,211,153,0.35)",
                  color: "#34d399",
                  caretColor: "#34d399",
                }}
              />
              <span className="text-sm font-semibold" style={{ color: "#a89bc2" }}>Min</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 mb-7">
              <label className="text-sm font-semibold mr-1" style={{ color: "#a89bc2" }}>Background:</label>
              {["#ffffff", "#f5efe0", "#e8eef2", "#fff9c4", "#dcedc8", "#0f172a", "#000000"].map(bg => (
                <button
                  key={bg}
                  onClick={() => setCustomBg(bg)}
                  className="w-7 h-7 rounded-lg transition-all"
                  style={{
                    background: bg,
                    border: customBg.toLowerCase() === bg ? "2px solid #34d399" : "1.5px solid rgba(255,255,255,0.2)",
                    transform: customBg.toLowerCase() === bg ? "scale(1.15)" : "scale(1)",
                    boxShadow: customBg.toLowerCase() === bg ? "0 0 0 2px rgba(52,211,153,0.3)" : "none",
                  }}
                  aria-label={bg}
                />
              ))}
              <label
                className="w-7 h-7 rounded-lg cursor-pointer relative overflow-hidden"
                style={{ border: "1.5px solid rgba(255,255,255,0.2)", background: "conic-gradient(red, orange, yellow, green, cyan, blue, magenta, red)" }}
                title="Custom color"
              >
                <input
                  type="color"
                  value={customBg}
                  onChange={e => setCustomBg(e.target.value)}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
              </label>
            </div>

            <button
              onClick={startCustomTestEn}
              disabled={!customTextEn.trim()}
              className="w-full py-4 rounded-2xl text-lg font-bold transition-all active:scale-[0.98]"
              style={{
                background: customTextEn.trim() ? "#f5a623" : "rgba(45,26,90,0.5)",
                color: customTextEn.trim() ? "#12082a" : "#4a3860",
                cursor: customTextEn.trim() ? "pointer" : "not-allowed",
              }}
            >
              Start Custom Test →
            </button>
          </div>
        </div>

        <style>{`textarea::placeholder { color: rgba(90,90,110,0.6); }`}</style>
      </div>
    );
  }

  // ── EN CUSTOM TYPING ──────────────────────────────────────────────────────
  if (screen === "en-custom-typing") {
    const passage = customPassageRef.current;
    const passageChars = passage.split("");
    const typedLen = customTyped.length;
    const timerColor = customTimeLeft <= 10 ? "#e8473f" : customTimeLeft <= 30 ? "#f97316" : "#34d399";
    const timerPercent = (customTimeLeft / customDurationSecRef.current) * 100;
    const progressPct = passage.length > 0 ? Math.min((typedLen / passage.length) * 100, 100) : 0;

    return (
      <div
        className="min-h-screen flex flex-col"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', sans-serif" }}
      >
        <div
          className="sticky top-0 z-10 px-4 py-3"
          style={{ background: "rgba(18,8,42,0.97)", borderBottom: "1px solid rgba(245,166,35,0.1)", backdropFilter: "blur(10px)" }}
        >
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <button
              onClick={() => {
                if (customTimerRef.current) clearInterval(customTimerRef.current);
                setScreen("en-custom-setup"); setCustomStarted(false); setCustomTyped("");
              }}
              className="text-sm px-3 py-1.5 rounded-lg transition-all hover:opacity-70 shrink-0"
              style={{ color: "#a89bc2", background: "rgba(45,26,90,0.6)" }}
            >
              ← Home
            </button>

            <div className="text-center">
              <div
                className="font-mono font-bold text-2xl leading-none"
                style={{ color: timerColor, transition: "color 0.5s" }}
              >
                {formatTime(customTimeLeft)}
              </div>
              {!customStarted && (
                <div className="text-xs mt-0.5 animate-pulse" style={{ color: "#6b5a8a" }}>
                  Timer starts when you begin typing
                </div>
              )}
              {customStarted && (
                <div className="text-xs mt-0.5" style={{ color: "#6b5a8a" }}>Time left</div>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="text-xs text-right" style={{ color: "#6b5a8a" }}>
                <span style={{ color: "#f5a623" }}>{typedLen}</span>/{passage.length}
              </div>
              <button
                onClick={finishCustom}
                className="text-sm px-4 py-1.5 rounded-lg font-bold transition-all hover:opacity-90 active:scale-95"
                style={{ background: "#f5a623", color: "#12082a" }}
              >
                Finish
              </button>
            </div>
          </div>

          <div className="max-w-5xl mx-auto mt-2 h-1 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.05)" }}>
            <div
              className="h-full rounded-full transition-all duration-1000"
              style={{ width: `${timerPercent}%`, background: timerColor }}
            />
          </div>
          <div className="max-w-5xl mx-auto mt-1 h-0.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.05)" }}>
            <div
              className="h-full rounded-full transition-all duration-200"
              style={{ width: `${progressPct}%`, background: "#a78bfa" }}
            />
          </div>
        </div>

        <div className="flex-1 flex flex-col max-w-5xl mx-auto w-full p-4 sm:p-6 gap-4">
          <div
            className="rounded-2xl p-6 overflow-y-auto flex-shrink-0"
            style={{
              background: customBg,
              color: contrastColor(customBg),
              border: "1.5px solid rgba(245,166,35,0.25)",
              maxHeight: "58vh",
              fontFamily: "'Times New Roman', Times, serif",
              fontSize: "clamp(1.1rem, 2.5vw, 1.4rem)",
              lineHeight: "2",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {passage}
          </div>

          <div className="flex flex-col">
            <textarea
              ref={customTextareaRef}
              value={customTyped}
              onChange={handleCustomType}
              placeholder="Start typing here..."
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              className="w-full rounded-2xl p-5 outline-none resize-none text-base overflow-y-auto"
              style={{
                background: customBg,
                border: `2px solid ${customStarted ? "rgba(245,166,35,0.3)" : "rgba(245,166,35,0.1)"}`,
                color: contrastColor(customBg),
                fontFamily: "'Times New Roman', Times, serif",
                fontSize: "clamp(1.1rem, 2.5vw, 1.35rem)",
                lineHeight: "2",
                caretColor: contrastColor(customBg),
                height: "8.5rem",
              }}
            />
            <div className="text-xs text-center mt-2" style={{ color: "#4a3860" }}>
              Type accurately · Use Backspace to correct
            </div>
          </div>
        </div>

        <style>{`
          @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0} }
          textarea::placeholder { color: rgba(90,90,110,0.6); }
        `}</style>
      </div>
    );
  }

  // ── EN CUSTOM RESULT ─────────────────────────────────────────────────────
  if (screen === "en-custom-result" && customResult) {
    const { wpm, wpmNoSpace, accuracy: acc, correctChars, totalChars, wrongWords,
      correctWords, totalPassageWords, elapsed, typed, passage } = customResult;
    const pass = wpm >= 25 && acc >= 95;
    const passageWords = passage.trim().split(/\s+/).filter(Boolean);
    const typedWords = typed.trim().split(/\s+/).filter(Boolean);

    return (
      <div
        className="min-h-screen p-4 sm:p-6"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', sans-serif" }}
      >
        <div className="max-w-2xl mx-auto">
          <div
            className="rounded-2xl py-4 px-6 text-center mb-5 font-bold text-xl tracking-wide"
            style={{
              background: pass ? "rgba(52,211,153,0.12)" : "rgba(232,71,63,0.12)",
              border: `2px solid ${pass ? "#34d399" : "#e8473f"}`,
              color: pass ? "#34d399" : "#e8473f",
            }}
          >
            Final Result: {pass ? "✅ PASS" : "❌ FAIL"}
          </div>

          <div
            className="rounded-2xl p-5 mb-5"
            style={{ background: "rgba(26,13,58,0.85)", border: "1.5px solid rgba(245,166,35,0.18)" }}
          >
            <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
              <StatRow label="Language" value="English (Custom)" />
              <StatRow label="WPM (with space)" value={String(wpm)} highlight />
              <StatRow label="WPM (without space)" value={String(wpmNoSpace)} highlight />
              <StatRow label="Time taken" value={fmtElapsedEn(elapsed)} />
              <StatRow label="Accuracy" value={`${acc}%`} highlight />
              <StatRow label="Total words (passage)" value={String(totalPassageWords)} />
              <StatRow label="Correct keystrokes" value={String(correctChars)} />
              <StatRow label="Words typed" value={String(typedWords.length)} />
              <StatRow label="Wrong words" value={String(wrongWords)} bad={wrongWords > 0} />
            </div>
            <div className="mt-3 pt-3 text-xs text-center" style={{ color: "#4a3860", borderTop: "1px solid rgba(255,255,255,0.05)" }}>
              # 5 characters = 1 word · Total typed: {totalChars} chars
            </div>
          </div>

          <div
            className="rounded-2xl p-5 mb-5"
            style={{ background: "rgba(26,13,58,0.85)", border: "1.5px solid rgba(245,166,35,0.12)" }}
          >
            <h3 className="font-bold text-base mb-4" style={{ color: "#fdf4e3" }}>
              Your text vs original passage
            </h3>

            <div className="mb-4">
              <div className="text-xs mb-2 font-semibold" style={{ color: "#a89bc2" }}>
                Your text <span style={{ color: "#e8473f" }}>(errors in red)</span>:
              </div>
              <div
                className="rounded-xl p-4 leading-loose text-sm"
                style={{
                  background: "rgba(45,26,90,0.5)",
                  border: "1px solid rgba(255,255,255,0.06)",
                  minHeight: "60px",
                }}
              >
                {typedWords.length === 0 ? (
                  <span style={{ color: "#4a3860" }}>Nothing typed</span>
                ) : (
                  typedWords.map((word, i) => {
                    const isWrong = i >= passageWords.length || word !== passageWords[i];
                    return (
                      <span key={i}>
                        <span
                          style={{
                            color: isWrong ? "#e8473f" : "#34d399",
                            textDecoration: isWrong ? "underline" : "none",
                            fontWeight: isWrong ? "600" : "normal",
                          }}
                        >
                          {word}
                        </span>
                        {" "}
                      </span>
                    );
                  })
                )}
              </div>
            </div>

            <div>
              <div className="text-xs mb-2 font-semibold" style={{ color: "#a89bc2" }}>
                Original passage:
              </div>
              <div
                className="rounded-xl p-4 leading-loose text-sm"
                style={{
                  background: "rgba(45,26,90,0.5)",
                  border: "1px solid rgba(255,255,255,0.06)",
                  color: "rgba(253,244,227,0.75)",
                  whiteSpace: "pre-wrap",
                }}
              >
                {passage}
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => { setScreen("en-custom-setup"); setCustomTyped(""); setCustomStarted(false); }}
              className="flex-1 py-3.5 rounded-xl font-bold transition-all hover:opacity-90 active:scale-95"
              style={{ background: "#f5a623", color: "#12082a" }}
            >
              Try Again
            </button>
            <button
              onClick={() => setScreen("en-home")}
              className="flex-1 py-3.5 rounded-xl font-bold transition-all hover:opacity-80 active:scale-95"
              style={{ background: "rgba(45,26,90,0.8)", color: "#fdf4e3", border: "1px solid rgba(245,166,35,0.2)" }}
            >
              Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── EN WPM CALCULATOR ───────────────────────────────────────────────────
  if (screen === "en-wpm-calc") {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-8"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', sans-serif" }}
      >
        <div className="w-full max-w-xl">
          <button
            onClick={() => { setCalcResult(null); setScreen("en-home"); }}
            className="text-sm px-3 py-1.5 rounded-lg mb-6 transition-all hover:opacity-70"
            style={{ color: "#a89bc2", background: "rgba(45,26,90,0.5)" }}
          >
            ← Home
          </button>

          <div
            className="rounded-3xl p-8"
            style={{ background: "rgba(26,13,58,0.9)", border: "1.5px solid rgba(99,179,237,0.25)" }}
          >
            <div className="text-4xl mb-3 text-center">🧮</div>
            <h2 className="text-2xl font-bold text-center mb-1" style={{ color: "#63b3ed" }}>
              WPM Calculator
            </h2>
            <p className="text-sm text-center mb-1" style={{ color: "#a89bc2" }}>
              Paste your typed text and set the time
            </p>
            <p className="text-xs text-center mb-7 px-4" style={{ color: "#4a5568" }}>
              Standard rule: 1 Word = 5 Characters (incl. spaces &amp; punctuation) &nbsp;·&nbsp; WPM = Characters ÷ 5 ÷ minutes
            </p>

            <textarea
              value={calcText}
              onChange={e => { setCalcText(e.target.value); setCalcResult(null); }}
              placeholder="Paste your typed text here..."
              rows={6}
              className="w-full rounded-2xl p-4 text-base outline-none resize-none mb-2"
              style={{
                background: "rgba(45,26,90,0.7)",
                border: `2px solid ${calcText.trim() ? "rgba(99,179,237,0.35)" : "rgba(255,255,255,0.07)"}`,
                color: "#fdf4e3",
                fontSize: "1rem",
                lineHeight: "1.8",
                caretColor: "#63b3ed",
              }}
            />
            {calcText.trim() && (
              <div className="text-xs mb-5 text-center" style={{ color: "#4a5568" }}>
                {calcText.length} chars (with space) &nbsp;·&nbsp;
                {calcText.replace(/\s/g, "").length} chars (without space) &nbsp;·&nbsp;
                {calcText.trim().split(/\s+/).filter(Boolean).length} words
              </div>
            )}

            <div className="flex items-center justify-center gap-3 mb-7">
              <span className="text-sm font-semibold" style={{ color: "#a89bc2" }}>Time:</span>
              <div className="flex items-center gap-1">
                <input
                  type="number" min={0} max={999} value={calcMins}
                  onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v) && v >= 0) { setCalcMins(v); setCalcResult(null); } }}
                  className="py-2 px-3 rounded-xl text-center text-base font-bold outline-none w-20"
                  style={{ background: "rgba(45,26,90,0.8)", border: "1.5px solid rgba(99,179,237,0.3)", color: "#63b3ed", caretColor: "#63b3ed" }}
                />
                <span className="text-sm font-semibold" style={{ color: "#6b5a8a" }}>min</span>
              </div>
              <div className="flex items-center gap-1">
                <input
                  type="number" min={0} max={59} value={calcSecs}
                  onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v) && v >= 0 && v <= 59) { setCalcSecs(v); setCalcResult(null); } }}
                  className="py-2 px-3 rounded-xl text-center text-base font-bold outline-none w-20"
                  style={{ background: "rgba(45,26,90,0.8)", border: "1.5px solid rgba(99,179,237,0.3)", color: "#63b3ed", caretColor: "#63b3ed" }}
                />
                <span className="text-sm font-semibold" style={{ color: "#6b5a8a" }}>sec</span>
              </div>
            </div>

            <button
              onClick={runCalc}
              disabled={!calcText.trim() || (calcMins === 0 && calcSecs === 0)}
              className="w-full py-4 rounded-2xl text-lg font-bold mb-6 transition-all active:scale-[0.98]"
              style={{
                background: calcText.trim() && (calcMins > 0 || calcSecs > 0) ? "#63b3ed" : "rgba(45,26,90,0.5)",
                color: calcText.trim() && (calcMins > 0 || calcSecs > 0) ? "#0a1628" : "#4a3860",
                cursor: calcText.trim() && (calcMins > 0 || calcSecs > 0) ? "pointer" : "not-allowed",
              }}
            >
              Check
            </button>

            {calcResult && (
              <div
                className="rounded-2xl overflow-hidden"
                style={{ border: "1px solid rgba(99,179,237,0.2)" }}
              >
                {[
                  { label: "WPM — With Space (÷5 standard)", value: calcResult.wpmWithSpace.toFixed(2), highlight: true },
                  { label: "WPM — Without Space (÷5 standard)", value: calcResult.wpmWithoutSpace.toFixed(2), highlight: true },
                  { label: "Total Characters (With Space)", value: String(calcResult.charsWithSpace), highlight: false },
                  { label: "Total Characters (Without Space)", value: String(calcResult.charsWithoutSpace), highlight: false },
                  { label: "Total Words (actual)", value: String(calcResult.totalWords), highlight: false },
                ].map((row, i, arr) => (
                  <div
                    key={i}
                    className="flex items-center justify-between px-5 py-4"
                    style={{
                      background: i % 2 === 0 ? "rgba(45,26,90,0.5)" : "rgba(26,13,58,0.6)",
                      borderBottom: i < arr.length - 1 ? "1px solid rgba(99,179,237,0.1)" : "none",
                    }}
                  >
                    <span className="text-sm" style={{ color: "#a89bc2" }}>
                      {row.label}
                    </span>
                    <span
                      className="text-base font-bold"
                      style={{ color: row.highlight ? "#63b3ed" : "#63b3ed" }}
                    >
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <style>{`textarea::placeholder { color: rgba(90,90,110,0.6); } input::-webkit-inner-spin-button { opacity: 0.4; }`}</style>
      </div>
    );
  }

  // ── CUSTOM RESULT ─────────────────────────────────────────────────────────────
  if (screen === "custom-result" && customResult) {
    const { wpm, wpmNoSpace, accuracy: acc, correctChars, totalChars, wrongWords,
      correctWords, totalPassageWords, elapsed, typed, passage } = customResult;
    const pass = wpm >= 25 && acc >= 95;
    const passageWords = passage.trim().split(/\s+/).filter(Boolean);
    const typedWords = typed.trim().split(/\s+/).filter(Boolean);

    return (
      <div
        className="min-h-screen p-4 sm:p-6"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', 'Hind Siliguri', sans-serif" }}
      >
        <div className="max-w-2xl mx-auto">
          {/* Pass/Fail Banner */}
          <div
            className="rounded-2xl py-4 px-6 text-center mb-5 font-bold text-xl tracking-wide"
            style={{
              background: pass ? "rgba(52,211,153,0.12)" : "rgba(232,71,63,0.12)",
              border: `2px solid ${pass ? "#34d399" : "#e8473f"}`,
              color: pass ? "#34d399" : "#e8473f",
            }}
          >
            চূড়ান্ত ফলাফল: {pass ? "✅ PASS" : "❌ FAIL"}
          </div>

          {/* Stats grid */}
          <div
            className="rounded-2xl p-5 mb-5"
            style={{ background: "rgba(26,13,58,0.85)", border: "1.5px solid rgba(245,166,35,0.18)" }}
          >
            <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
              <StatRow label="ভাষা" value="বাংলা (কাস্টম)" />
              <StatRow label="WPM (স্পেস সহ)" value={String(wpm)} highlight />
              <StatRow label="WPM (স্পেস ছাড়া)" value={String(wpmNoSpace)} highlight />
              <StatRow label="অনুশীলনকাল" value={fmtElapsed(elapsed)} />
              <StatRow label="নির্ভুলতা" value={`${acc}%`} highlight />
              <StatRow label="মোট শব্দ (প্যাসেজ)" value={String(totalPassageWords)} />
              <StatRow label="সঠিক কার্যস্ট্রোক" value={String(correctChars)} />
              <StatRow label="টাইপ করা শব্দ" value={String(typedWords.length)} />
              <StatRow label="ভুল শব্দ" value={String(wrongWords)} bad={wrongWords > 0} />
            </div>
            <div className="mt-3 pt-3 text-xs text-center" style={{ color: "#4a3860", borderTop: "1px solid rgba(255,255,255,0.05)" }}>
              # ৫ অক্ষর = ১ শব্দ · মোট টাইপ: {totalChars} অক্ষর
            </div>
          </div>

          {/* Comparison section */}
          <div
            className="rounded-2xl p-5 mb-5"
            style={{ background: "rgba(26,13,58,0.85)", border: "1.5px solid rgba(245,166,35,0.12)" }}
          >
            <h3 className="font-bold text-base mb-4" style={{ color: "#fdf4e3" }}>
              আপনার লেখা ও মূল Passage তুলনা
            </h3>

            {/* Typed text with errors highlighted */}
            <div className="mb-4">
              <div className="text-xs mb-2 font-semibold" style={{ color: "#a89bc2" }}>
                আপনার লেখা <span style={{ color: "#e8473f" }}>(ভুলগুলো লাল রঙে)</span>:
              </div>
              <div
                className="rounded-xl p-4 leading-loose text-sm"
                style={{
                  background: "rgba(45,26,90,0.5)",
                  border: "1px solid rgba(255,255,255,0.06)",
                  fontFamily: "'Hind Siliguri', sans-serif",
                  minHeight: "60px",
                }}
              >
                {typedWords.length === 0 ? (
                  <span style={{ color: "#4a3860" }}>কিছু টাইপ করা হয়নি</span>
                ) : (
                  typedWords.map((word, i) => {
                    const isWrong = i >= passageWords.length || word !== passageWords[i];
                    return (
                      <span key={i}>
                        <span
                          style={{
                            color: isWrong ? "#e8473f" : "#34d399",
                            textDecoration: isWrong ? "underline" : "none",
                            fontWeight: isWrong ? "600" : "normal",
                          }}
                        >
                          {word}
                        </span>
                        {" "}
                      </span>
                    );
                  })
                )}
              </div>
            </div>

            {/* Original passage */}
            <div>
              <div className="text-xs mb-2 font-semibold" style={{ color: "#a89bc2" }}>
                মূল Passage:
              </div>
              <div
                className="rounded-xl p-4 leading-loose text-sm"
                style={{
                  background: "rgba(45,26,90,0.5)",
                  border: "1px solid rgba(255,255,255,0.06)",
                  fontFamily: "'Hind Siliguri', sans-serif",
                  color: "rgba(253,244,227,0.75)",
                  whiteSpace: "pre-wrap",
                }}
              >
                {passage}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <button
              onClick={() => { setScreen("custom-setup"); setCustomTyped(""); setCustomStarted(false); }}
              className="flex-1 py-3.5 rounded-xl font-bold transition-all hover:opacity-90 active:scale-95"
              style={{ background: "#f5a623", color: "#12082a" }}
            >
              আবার চেষ্টা করুন
            </button>
            <button
              onClick={() => setScreen("home")}
              className="flex-1 py-3.5 rounded-xl font-bold transition-all hover:opacity-80 active:scale-95"
              style={{ background: "rgba(45,26,90,0.8)", color: "#fdf4e3", border: "1px solid rgba(245,166,35,0.2)" }}
            >
              হোম
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── CUSTOM TYPING ─────────────────────────────────────────────────────────────
  if (screen === "custom-typing") {
    const passage = customPassageRef.current;
    const passageChars = passage.split("");
    const typedLen = customTyped.length;
    const timerColor = customTimeLeft <= 10 ? "#e8473f" : customTimeLeft <= 30 ? "#f97316" : "#34d399";
    const timerPercent = (customTimeLeft / customDurationSecRef.current) * 100;
    const progressPct = passage.length > 0 ? Math.min((typedLen / passage.length) * 100, 100) : 0;

    return (
      <div
        className="min-h-screen flex flex-col"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', 'Hind Siliguri', sans-serif" }}
      >
        {/* Fixed header */}
        <div
          className="sticky top-0 z-10 px-4 py-3"
          style={{ background: "rgba(18,8,42,0.97)", borderBottom: "1px solid rgba(245,166,35,0.1)", backdropFilter: "blur(10px)" }}
        >
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <button
              onClick={() => {
                if (customTimerRef.current) clearInterval(customTimerRef.current);
                setScreen("custom-setup"); setCustomStarted(false); setCustomTyped("");
              }}
              className="text-sm px-3 py-1.5 rounded-lg transition-all hover:opacity-70 shrink-0"
              style={{ color: "#a89bc2", background: "rgba(45,26,90,0.6)" }}
            >
              ← হোম
            </button>

            {/* Timer */}
            <div className="text-center">
              <div
                className="font-mono font-bold text-2xl leading-none"
                style={{ color: timerColor, transition: "color 0.5s" }}
              >
                {formatTime(customTimeLeft)}
              </div>
              {!customStarted && (
                <div className="text-xs mt-0.5 animate-pulse" style={{ color: "#6b5a8a" }}>
                  টাইপ শুরু করলেই গণনা শুরু হবে
                </div>
              )}
              {customStarted && (
                <div className="text-xs mt-0.5" style={{ color: "#6b5a8a" }}>বাকি সময়</div>
              )}
            </div>

            {/* Progress + Finish */}
            <div className="flex items-center gap-3 shrink-0">
              <div className="text-xs text-right" style={{ color: "#6b5a8a" }}>
                <span style={{ color: "#f5a623" }}>{typedLen}</span>/{passage.length}
              </div>
              <button
                onClick={finishCustom}
                className="text-sm px-4 py-1.5 rounded-lg font-bold transition-all hover:opacity-90 active:scale-95"
                style={{ background: "#f5a623", color: "#12082a" }}
              >
                শেষ করুন
              </button>
            </div>
          </div>

          {/* Timer bar */}
          <div className="max-w-5xl mx-auto mt-2 h-1 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.05)" }}>
            <div
              className="h-full rounded-full transition-all duration-1000"
              style={{ width: `${timerPercent}%`, background: timerColor }}
            />
          </div>
          {/* Progress bar */}
          <div className="max-w-5xl mx-auto mt-1 h-0.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.05)" }}>
            <div
              className="h-full rounded-full transition-all duration-200"
              style={{ width: `${progressPct}%`, background: "#a78bfa" }}
            />
          </div>
        </div>

        {/* Main area */}
        <div className="flex-1 flex flex-col max-w-5xl mx-auto w-full p-4 sm:p-6 gap-4">
          {/* Passage display */}
          <div
            className="rounded-2xl p-6 overflow-y-auto flex-shrink-0"
            style={{
              background: customBg,
              color: contrastColor(customBg),
              border: "1.5px solid rgba(245,166,35,0.25)",
              maxHeight: "58vh",
              fontFamily: "'Nikosh', 'Hind Siliguri', sans-serif",
              fontSize: "clamp(1.15rem, 2.5vw, 1.5rem)",
              lineHeight: "2",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {passage}
          </div>

          {/* Typing textarea */}
          <div className="flex flex-col">
            <textarea
              ref={customTextareaRef}
              value={customTyped}
              onChange={handleCustomType}
              placeholder="এখানে টাইপ শুরু করুন..."
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              className="w-full rounded-2xl p-5 outline-none resize-none text-base overflow-y-auto"
              style={{
                background: customBg,
                border: `2px solid ${customStarted ? "rgba(245,166,35,0.3)" : "rgba(245,166,35,0.1)"}`,
                color: contrastColor(customBg),
                fontFamily: "'Nikosh', 'Hind Siliguri', sans-serif",
                fontSize: "clamp(1.15rem, 2.5vw, 1.45rem)",
                lineHeight: "2",
                caretColor: contrastColor(customBg),
                height: "8.5rem",
              }}
            />
            <div className="text-xs text-center mt-2" style={{ color: "#4a3860" }}>
              সঠিক বানানে টাইপ করুন · Backspace দিয়ে শোধরানো যাবে
            </div>
          </div>
        </div>

        <style>{`
          @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0} }
          textarea::placeholder { color: rgba(90,90,110,0.6); }
        `}</style>
      </div>
    );
  }

  // ── WPM CALCULATOR ─��─────────��───────────────────────────────────────────────
  if (screen === "wpm-calc") {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-8"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', 'Hind Siliguri', sans-serif" }}
      >
        <div className="w-full max-w-xl">
          <button
            onClick={() => { setCalcResult(null); setScreen("home"); }}
            className="text-sm px-3 py-1.5 rounded-lg mb-6 transition-all hover:opacity-70"
            style={{ color: "#a89bc2", background: "rgba(45,26,90,0.5)" }}
          >
            ← হোম
          </button>

          <div
            className="rounded-3xl p-8"
            style={{ background: "rgba(26,13,58,0.9)", border: "1.5px solid rgba(99,179,237,0.25)" }}
          >
            <div className="text-4xl mb-3 text-center">🧮</div>
            <h2 className="text-2xl font-bold text-center mb-1" style={{ color: "#63b3ed" }}>
              WPM Calculator
            </h2>
            <p className="text-sm text-center mb-1" style={{ color: "#a89bc2" }}>
              টাইপ করা টেক্সট পেস্ট করুন এবং সময় দিন
            </p>
            <p className="text-xs text-center mb-7 px-4" style={{ color: "#4a5568" }}>
              স্ট্যান্ডার্ড নিয়ম: ১ Word = ৫ Character (স্পেস ও punctuation সহ) &nbsp;·&nbsp; WPM = Characters ÷ 5 ÷ মিনিট
            </p>

            {/* Text input */}
            <textarea
              value={calcText}
              onChange={e => { setCalcText(e.target.value); setCalcResult(null); }}
              placeholder="এখানে টাইপ করা টেক্সটটি পেস্ট করুন..."
              rows={6}
              className="w-full rounded-2xl p-4 text-base outline-none resize-none mb-2"
              style={{
                background: "rgba(45,26,90,0.7)",
                border: `2px solid ${calcText.trim() ? "rgba(99,179,237,0.35)" : "rgba(255,255,255,0.07)"}`,
                color: "#fdf4e3",
                fontFamily: "'Hind Siliguri', sans-serif",
                fontSize: "1rem",
                lineHeight: "1.8",
                caretColor: "#63b3ed",
              }}
            />
            {calcText.trim() && (
              <div className="text-xs mb-5 text-center" style={{ color: "#4a5568" }}>
                {calcText.length} অক্ষর (স্পেস সহ) &nbsp;·&nbsp;
                {calcText.replace(/\s/g, "").length} অক্ষর (স্পেস ছাড়া) &nbsp;·&nbsp;
                {calcText.trim().split(/\s+/).filter(Boolean).length} শব্দ
              </div>
            )}

            {/* Time inputs */}
            <div className="flex items-center justify-center gap-3 mb-7">
              <span className="text-sm font-semibold" style={{ color: "#a89bc2" }}>সময়:</span>
              <div className="flex items-center gap-1">
                <input
                  type="number" min={0} max={999} value={calcMins}
                  onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v) && v >= 0) { setCalcMins(v); setCalcResult(null); } }}
                  className="py-2 px-3 rounded-xl text-center text-base font-bold outline-none w-20"
                  style={{ background: "rgba(45,26,90,0.8)", border: "1.5px solid rgba(99,179,237,0.3)", color: "#63b3ed", caretColor: "#63b3ed" }}
                />
                <span className="text-sm font-semibold" style={{ color: "#6b5a8a" }}>মিনিট</span>
              </div>
              <div className="flex items-center gap-1">
                <input
                  type="number" min={0} max={59} value={calcSecs}
                  onChange={e => { const v = parseInt(e.target.value); if (!isNaN(v) && v >= 0 && v <= 59) { setCalcSecs(v); setCalcResult(null); } }}
                  className="py-2 px-3 rounded-xl text-center text-base font-bold outline-none w-20"
                  style={{ background: "rgba(45,26,90,0.8)", border: "1.5px solid rgba(99,179,237,0.3)", color: "#63b3ed", caretColor: "#63b3ed" }}
                />
                <span className="text-sm font-semibold" style={{ color: "#6b5a8a" }}>সেকেন্ড</span>
              </div>
            </div>

            {/* Check button */}
            <button
              onClick={runCalc}
              disabled={!calcText.trim() || (calcMins === 0 && calcSecs === 0)}
              className="w-full py-4 rounded-2xl text-lg font-bold mb-6 transition-all active:scale-[0.98]"
              style={{
                background: calcText.trim() && (calcMins > 0 || calcSecs > 0) ? "#63b3ed" : "rgba(45,26,90,0.5)",
                color: calcText.trim() && (calcMins > 0 || calcSecs > 0) ? "#0a1628" : "#4a3860",
                cursor: calcText.trim() && (calcMins > 0 || calcSecs > 0) ? "pointer" : "not-allowed",
              }}
            >
              চেক করুন
            </button>

            {/* Results */}
            {calcResult && (
              <div
                className="rounded-2xl overflow-hidden"
                style={{ border: "1px solid rgba(99,179,237,0.2)" }}
              >
                {[
                  { label: "WPM — With Space (÷5 স্ট্যান্ডার্ড)", value: calcResult.wpmWithSpace.toFixed(2), highlight: true },
                  { label: "WPM — Without Space (÷5 স্ট্যান্ডার্ড)", value: calcResult.wpmWithoutSpace.toFixed(2), highlight: true },
                  { label: "Total Characters (With Space)", value: String(calcResult.charsWithSpace), highlight: false },
                  { label: "Total Characters (Without Space)", value: String(calcResult.charsWithoutSpace), highlight: false },
                  { label: "Total Words (actual)", value: String(calcResult.totalWords), highlight: false },
                ].map((row, i, arr) => (
                  <div
                    key={i}
                    className="flex items-center justify-between px-5 py-4"
                    style={{
                      background: i % 2 === 0 ? "rgba(45,26,90,0.5)" : "rgba(26,13,58,0.6)",
                      borderBottom: i < arr.length - 1 ? "1px solid rgba(99,179,237,0.1)" : "none",
                    }}
                  >
                    <span className="text-sm" style={{ color: "#a89bc2", fontFamily: "'Hind Siliguri', sans-serif" }}>
                      {row.label}
                    </span>
                    <span
                      className="text-base font-bold"
                      style={{ color: row.highlight ? "#63b3ed" : "#63b3ed" }}
                    >
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <style>{`textarea::placeholder { color: rgba(90,90,110,0.6); } input::-webkit-inner-spin-button { opacity: 0.4; }`}</style>
      </div>
    );
  }

  // ── CUSTOM SETUP ──────────────────────────────────────────────────────────────
  if (screen === "custom-setup") {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-8"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', 'Hind Siliguri', sans-serif" }}
      >
        <div className="w-full max-w-xl">
          <button
            onClick={() => setScreen("home")}
            className="text-sm px-3 py-1.5 rounded-lg mb-6 transition-all hover:opacity-70"
            style={{ color: "#a89bc2", background: "rgba(45,26,90,0.5)" }}
          >
            ← হোম
          </button>

          <div
            className="rounded-3xl p-8"
            style={{ background: "rgba(26,13,58,0.9)", border: "1.5px solid rgba(52,211,153,0.25)" }}
          >
            <div className="text-4xl mb-3 text-center">📝</div>
            <h2 className="text-2xl font-bold text-center mb-1" style={{ color: "#34d399" }}>
              কাস্টম টেক্সট প্র্যাকটিস
            </h2>
            <p className="text-sm text-center mb-7" style={{ color: "#a89bc2" }}>
              প্যাসেজ পেস্ট করে পরীক্ষা দিন
            </p>

            {/* Textarea for pasting */}
            <textarea
              value={customText}
              onChange={e => setCustomText(e.target.value)}
              placeholder="এখানে আপনার কাস্টম টেক্সটটি পেস্ট (Paste) করুন..."
              rows={6}
              className="w-full rounded-2xl p-4 text-base outline-none resize-none mb-5"
              style={{
                background: customBg,
                border: `2px solid ${customText.trim() ? "rgba(52,211,153,0.35)" : "rgba(255,255,255,0.07)"}`,
                color: contrastColor(customBg),
                fontFamily: "'Hind Siliguri', sans-serif",
                fontSize: "1rem",
                lineHeight: "1.8",
                caretColor: contrastColor(customBg),
              }}
            />

            {customText.trim() && (
              <div className="text-xs mb-4 text-center" style={{ color: "#6b5a8a" }}>
                {customText.trim().split(/\s+/).filter(Boolean).length} শব্দ · {customText.trim().length} অক্ষর
              </div>
            )}

            {/* Duration */}
            <div className="flex items-center justify-center gap-3 mb-4">
              <label className="text-sm font-semibold" style={{ color: "#a89bc2" }}>সময়:</label>
              <input
                type="text"
                inputMode="decimal"
                value={customDurStr}
                onChange={e => {
                  const raw = e.target.value;
                  if (!/^\d{0,3}(\.\d{0,2})?$/.test(raw)) return;
                  setCustomDurStr(raw);
                  const v = parseFloat(raw);
                  if (!isNaN(v)) setCustomDurationMins(v);
                }}
                placeholder="1"
                className="py-2 px-3 rounded-xl text-center text-base font-bold outline-none w-24"
                style={{
                  background: "rgba(45,26,90,0.8)",
                  border: "1.5px solid rgba(52,211,153,0.35)",
                  color: "#34d399",
                  caretColor: "#34d399",
                }}
              />
              <span className="text-sm font-semibold" style={{ color: "#a89bc2" }}>Min</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 mb-7">
              <label className="text-sm font-semibold mr-1" style={{ color: "#a89bc2" }}>ব্যাকগ্রাউন্ড:</label>
              {["#ffffff", "#f5efe0", "#e8eef2", "#fff9c4", "#dcedc8", "#0f172a", "#000000"].map(bg => (
                <button
                  key={bg}
                  onClick={() => setCustomBg(bg)}
                  className="w-7 h-7 rounded-lg transition-all"
                  style={{
                    background: bg,
                    border: customBg.toLowerCase() === bg ? "2px solid #34d399" : "1.5px solid rgba(255,255,255,0.2)",
                    transform: customBg.toLowerCase() === bg ? "scale(1.15)" : "scale(1)",
                    boxShadow: customBg.toLowerCase() === bg ? "0 0 0 2px rgba(52,211,153,0.3)" : "none",
                  }}
                  aria-label={bg}
                />
              ))}
              <label
                className="w-7 h-7 rounded-lg cursor-pointer relative overflow-hidden"
                style={{ border: "1.5px solid rgba(255,255,255,0.2)", background: "conic-gradient(red, orange, yellow, green, cyan, blue, magenta, red)" }}
                title="Custom color"
              >
                <input
                  type="color"
                  value={customBg}
                  onChange={e => setCustomBg(e.target.value)}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
              </label>
            </div>

            <button
              onClick={startCustomTest}
              disabled={!customText.trim()}
              className="w-full py-4 rounded-2xl text-lg font-bold transition-all active:scale-[0.98]"
              style={{
                background: customText.trim() ? "#f5a623" : "rgba(45,26,90,0.5)",
                color: customText.trim() ? "#12082a" : "#4a3860",
                cursor: customText.trim() ? "pointer" : "not-allowed",
              }}
            >
              Start Custom Test →
            </button>
          </div>
        </div>

        <style>{`textarea::placeholder { color: rgba(90,90,110,0.6); }`}</style>
      </div>
    );
  }

  // ── WPM RESULT ────────────────────────────────────────────────────────────────
  if (screen === "wpm-result" && wpmResult) {
    const chartData = wpmHistory.slice(-20).map((r, i) => ({
      session: i + 1, wpm: r.wpm, date: formatShortDate(r.date),
    }));
    const maxWpm = Math.max(...chartData.map(d => d.wpm), 10);
    const avgWpm = chartData.length > 1
      ? Math.round(chartData.slice(0, -1).reduce((s, d) => s + d.wpm, 0) / (chartData.length - 1))
      : 0;

    return (
      <div className="min-h-screen flex flex-col items-center p-4 sm:p-6"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', 'Hind Siliguri', sans-serif" }}>
        <div className="w-full max-w-lg mt-4">
          <div className="rounded-3xl p-8 mb-5 text-center"
            style={{ background: "linear-gradient(135deg, #1a0d3a, #2d1a5a)", border: "1.5px solid rgba(245,166,35,0.3)" }}>
            <div className="text-5xl mb-3">{wpmResult.wpm >= 50 ? "🚀" : wpmResult.wpm >= 30 ? "⚡" : "💪"}</div>
            <div className="font-bold mb-0.5 leading-none"
              style={{ fontSize: "clamp(3.5rem, 14vw, 6rem)", color: "#f5a623" }}>{wpmResult.wpm}</div>
            <div className="text-sm mb-5" style={{ color: "#a89bc2" }}>
              স্ট্যান্ডার্ড WPM · {wpmResult.duration} সেকেন্ড পরীক্ষা
            </div>
            <div className="grid grid-cols-3 gap-3 mb-6">
              <Stat label="শব্দ" value={wpmResult.words} color="#34d399" />
              <Stat label="নির্ভুলতা" value={`${wpmResult.accuracy}%`} color="#f5a623" />
              <Stat label="অক্ষর" value={wpmResult.chars} color="#a78bfa" />
            </div>
            <div className="flex gap-3">
              <button onClick={() => { setScreen("wpm-test"); setWpmPhase("setup"); setWpmTimeLeft(wpmDuration); }}
                className="flex-1 py-3.5 rounded-xl font-bold transition-all hover:opacity-90 active:scale-95"
                style={{ background: "#f5a623", color: "#12082a" }}>আবার চেষ্টা করুন</button>
              <button onClick={() => setScreen("home")}
                className="flex-1 py-3.5 rounded-xl font-bold transition-all hover:opacity-80 active:scale-95"
                style={{ background: "rgba(45,26,90,0.8)", color: "#fdf4e3", border: "1px solid rgba(245,166,35,0.2)" }}>হোম</button>
            </div>
          </div>
          <div className="rounded-3xl p-6"
            style={{ background: "rgba(26,13,58,0.8)", border: "1.5px solid rgba(245,166,35,0.12)" }}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base" style={{ color: "#fdf4e3" }}>📈 অগ্রগতির গ্রাফ</h3>
              <span className="text-xs" style={{ color: "#a89bc2" }}>শেষ {chartData.length} সেশন</span>
            </div>
            {chartData.length < 2 ? (
              <div className="py-12 text-center rounded-xl text-sm"
                style={{ background: "rgba(45,26,90,0.4)", color: "#a89bc2" }}>
                আরও পরীক্ষা দিন — গ্রাফ দেখতে কমপক্ষে ২টি সেশন দরকার
              </div>
            ) : (
              <>
                {avgWpm > 0 && (
                  <div className="flex gap-4 mb-4 text-xs" style={{ color: "#a89bc2" }}>
                    <span>গড় WPM: <strong style={{ color: "#f5a623" }}>{avgWpm}</strong></span>
                    <span>সর্বোচ্চ: <strong style={{ color: "#34d399" }}>{Math.max(...chartData.map(d => d.wpm))}</strong></span>
                  </div>
                )}
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="date" tick={{ fill: "#6b5a8a", fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, Math.ceil(maxWpm * 1.2)]} tick={{ fill: "#6b5a8a", fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ background: "#1a0d3a", border: "1px solid rgba(245,166,35,0.3)", borderRadius: "10px", color: "#fdf4e3", fontSize: "12px" }}
                      formatter={(v: number) => [`${v} WPM`, "স্পিড"]}
                      labelFormatter={(l) => `তারিখ: ${l}`}
                    />
                    <Line type="monotone" dataKey="wpm" stroke="#f5a623" strokeWidth={2}
                      dot={(props) => {
                        const { cx, cy, index } = props;
                        const isLast = index === chartData.length - 1;
                        return <circle key={`dot-${index}`} cx={cx} cy={cy} r={isLast ? 6 : 3}
                          fill={isLast ? "#f5a623" : "#2d1a5a"} stroke="#f5a623" strokeWidth={isLast ? 3 : 1.5} />;
                      }}
                      activeDot={{ r: 6, fill: "#f5a623" }} />
                  </LineChart>
                </ResponsiveContainer>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── WPM TEST ──────────────────────────────────────────────────────────────────
  if (screen === "wpm-test") {
    const wpmCurrent = wpmPool[wpmIdx] ?? "";
    const wpmUpcoming = wpmPool.slice(wpmIdx + 1, wpmIdx + 4);
    const wpmAccuracy = wpmTotalAttemptsRef.current > 0
      ? Math.round((wpmCorrectWordsRef.current / wpmTotalAttemptsRef.current) * 100) : 0;
    const timerPercent = (wpmTimeLeft / wpmDuration) * 100;
    const timerColor = wpmTimeLeft <= 10 ? "#e8473f" : wpmTimeLeft <= 20 ? "#f97316" : "#34d399";

    return (
      <div className="min-h-screen flex flex-col items-center p-4 sm:p-6"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', 'Hind Siliguri', sans-serif" }}>
        <div className="w-full max-w-lg mt-3 mb-5">
          <div className="flex items-center justify-between mb-3">
            <button onClick={() => { if (wpmTimerRef.current) clearInterval(wpmTimerRef.current); setScreen("home"); setWpmPhase("setup"); }}
              className="text-sm px-3 py-1 rounded-lg transition-all hover:opacity-70"
              style={{ color: "#a89bc2", background: "rgba(45,26,90,0.5)" }}>← হোম</button>
            <div className="text-sm font-semibold px-3 py-1 rounded-full"
              style={{ color: "#f5a623", background: "rgba(0,0,0,0.3)", border: "1px solid rgba(245,166,35,0.3)" }}>⚡ WPM পরীক্ষা</div>
            <div style={{ width: "60px" }} />
          </div>
        </div>

        <div className="w-full max-w-lg">
          {wpmPhase === "setup" && (
            <div className="rounded-3xl p-10 text-center"
              style={{ background: "linear-gradient(135deg, #1a0d3a, #2d1a5a)", border: "1.5px solid rgba(245,166,35,0.25)" }}>
              <div className="text-5xl mb-4">⚡</div>
              <h2 className="text-2xl font-bold mb-2" style={{ color: "#f5a623" }}>WPM পরীক্ষা</h2>
              <p className="text-sm mb-8" style={{ color: "#a89bc2" }}>নির্ধারিত সময়ে যত বেশি শব্দ টাইপ করতে পারেন — স্ট্যান্ডার্ড WPM মাপা হবে</p>
              <div className="mb-8">
                <p className="text-xs mb-3" style={{ color: "#a89bc2" }}>সময় বেছে নিন</p>
                <div className="flex gap-3 justify-center mb-3">
                  {WPM_PRESET_DURATIONS.map(d => (
                    <button key={d} onClick={() => { setWpmDuration(d); setWpmCustomStr(""); }}
                      className="px-6 py-3 rounded-xl font-bold text-sm transition-all hover:scale-105 active:scale-95"
                      style={wpmDuration === d && !wpmCustomStr ? { background: "#f5a623", color: "#12082a" } : { background: "rgba(45,26,90,0.8)", color: "#a89bc2", border: "1px solid rgba(245,166,35,0.2)" }}>
                      {d}s
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 justify-center">
                  <span className="text-xs" style={{ color: "#6b5a8a" }}>অথবা কাস্টম:</span>
                  <div className="relative flex items-center">
                    <input type="text" inputMode="decimal"
                      value={wpmCustomStr}
                      placeholder="যেমন: 1.5"
                      onChange={e => { const raw = e.target.value; if (!/^\d{0,3}(\.\d{0,2})?$/.test(raw)) return; setWpmCustomStr(raw); const m = parseFloat(raw); if (!isNaN(m) && m >= 0.1 && m <= 60) setWpmDuration(Math.round(m * 60)); }}
                      className="py-2 pl-3 pr-14 rounded-xl text-sm outline-none w-36"
                      style={{ background: "rgba(45,26,90,0.8)", border: `1.5px solid ${wpmCustomStr ? "#f5a623" : "rgba(245,166,35,0.2)"}`, color: "#fdf4e3", caretColor: "#f5a623" }} />
                    <span className="absolute right-3 text-xs pointer-events-none" style={{ color: "#6b5a8a" }}>মিনিট</span>
                  </div>
                  {wpmCustomStr && <span className="text-xs" style={{ color: "#f5a623" }}>= {wpmDuration}s</span>}
                </div>
              </div>
              <button onClick={startWpmTest}
                className="w-full py-4 rounded-2xl text-lg font-bold transition-all hover:opacity-90 hover:scale-[1.02] active:scale-[0.98]"
                style={{ background: "#f5a623", color: "#12082a" }}>শুরু করুন →</button>
              {wpmHistory.length > 0 && (
                <div className="mt-6 pt-5" style={{ borderTop: "1px solid rgba(245,166,35,0.1)" }}>
                  <p className="text-xs mb-2" style={{ color: "#a89bc2" }}>আপনার সেরা স্কোর</p>
                  <div className="text-2xl font-bold" style={{ color: "#f5a623" }}>{Math.max(...wpmHistory.map(r => r.wpm))} WPM</div>
                  <div className="text-xs mt-1" style={{ color: "#6b5a8a" }}>মোট {wpmHistory.length}টি সেশন সম্পন্ন</div>
                </div>
              )}
            </div>
          )}

          {wpmPhase === "running" && (
            <>
              <div className="flex items-center justify-between mb-4">
                <div className="text-center">
                  <div className="font-bold font-mono text-4xl leading-none" style={{ color: timerColor, transition: "color 0.5s" }}>{formatTime(wpmTimeLeft)}</div>
                  <div className="text-xs mt-1" style={{ color: "#a89bc2" }}>বাকি সময়</div>
                </div>
                <div className="text-center">
                  <div className="font-bold text-4xl leading-none" style={{ color: "#f5a623" }}>{wpmLiveWpm}</div>
                  <div className="text-xs mt-1" style={{ color: "#a89bc2" }}>WPM</div>
                </div>
                <div className="text-center">
                  <div className="font-bold text-2xl leading-none" style={{ color: "#34d399" }}>{wpmDisplayWords}</div>
                  <div className="text-xs mt-1" style={{ color: "#a89bc2" }}>শব্দ</div>
                </div>
              </div>
              <div className="h-1.5 rounded-full overflow-hidden mb-5" style={{ background: "rgba(255,255,255,0.07)" }}>
                <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${timerPercent}%`, background: `linear-gradient(90deg, ${timerColor}, ${timerColor}88)` }} />
              </div>
              <div className="w-full rounded-3xl mb-4 overflow-hidden"
                style={{ border: `2px solid ${wpmInputStatus === "correct" ? "#34d399" : wpmInputStatus === "wrong" ? "#e8473f" : "rgba(245,166,35,0.2)"}`, boxShadow: "0 8px 40px rgba(0,0,0,0.4)", transition: "border-color 0.2s" }}>
                <div className="relative flex flex-col items-center justify-center py-14 px-8"
                  style={{ background: "linear-gradient(135deg, #2d1a5a, #1a0d3a)" }}>
                  <div className="absolute top-0 right-0 w-40 h-40 rounded-full opacity-[0.06] bg-white translate-x-12 -translate-y-12 pointer-events-none" />
                  <div className="font-bold text-center leading-snug select-none w-full px-2 break-words"
                    style={{ color: wpmInputStatus === "correct" ? "#34d399" : wpmInputStatus === "wrong" ? "#e8473f" : "#fdf4e3", fontFamily: "'Hind Siliguri', sans-serif", fontSize: wpmCurrent.length <= 6 ? "clamp(2.5rem, 9vw, 5rem)" : wpmCurrent.length <= 12 ? "clamp(2rem, 7vw, 3.5rem)" : "clamp(1.4rem, 5vw, 2.5rem)", transition: "color 0.2s" }}>
                    {wpmCurrent}
                  </div>
                  {wpmUpcoming.length > 0 && (
                    <div className="flex flex-wrap gap-3 mt-5 justify-center">
                      {wpmUpcoming.map((w, i) => (
                        <span key={i} className="text-sm px-2 py-0.5 rounded-lg"
                          style={{ color: `rgba(168,155,194,${0.6 - i * 0.15})`, fontFamily: "'Hind Siliguri', sans-serif", background: "rgba(255,255,255,0.04)" }}>{w}</span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="mb-4">
                <input ref={wpmInputRef} value={wpmInput} onChange={handleWpmChange} onKeyDown={handleWpmKeyDown}
                  disabled={wpmInputStatus === "correct"} placeholder="এখানে টাইপ করুন..."
                  autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
                  className="w-full py-5 px-6 rounded-2xl text-3xl text-center outline-none transition-all duration-200"
                  style={{ background: "rgba(45,26,90,0.8)", border: `2px solid ${wpmInputStatus === "correct" ? "#34d399" : wpmInputStatus === "wrong" ? "#e8473f" : wpmInput.length > 0 ? "rgba(245,166,35,0.45)" : "rgba(245,166,35,0.12)"}`, color: wpmInputStatus === "correct" ? "#34d399" : wpmInputStatus === "wrong" ? "#e8473f" : "#fdf4e3", fontFamily: "'Hind Siliguri', sans-serif", caretColor: "#f5a623" }} />
              </div>
              <div className="text-center text-xs" style={{ color: "#6b5a8a" }}>
                নির্ভুলতা: {wpmTotalAttemptsRef.current > 0 ? `${wpmAccuracy}%` : "—"}&nbsp;·&nbsp;{wpmDisplayChars} অক্ষর&nbsp;·&nbsp;Enter → ভুল গণনা
              </div>
            </>
          )}
        </div>
        <style>{`input::placeholder { color: rgba(168,155,194,0.45); }`}</style>
      </div>
    );
  }

  // ── HOME ──────────────────────────────────────────────────────────────────────
  if (screen === "home") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-8"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', 'Hind Siliguri', sans-serif" }}>
        <div className="w-full max-w-2xl">
          <div className="mb-4">
            <button onClick={() => setScreen("landing")}
              className="text-sm px-3 py-1.5 rounded-lg transition-all hover:opacity-70"
              style={{ color: "#64748b", background: "rgba(30,15,60,0.6)" }}>← Back</button>
          </div>
          <div className="text-center mb-8">
            <div className="text-5xl mb-3">🇧🇩</div>
            <h1 className="text-4xl sm:text-5xl font-bold mb-2" style={{ color: "#f5a623" }}>বাংলা টাইপিং অনুশীলন</h1>
            <p className="text-base sm:text-lg" style={{ color: "#a89bc2" }}>শব্দ দেখুন, টাইপ করুন, মুখস্থ করুন</p>
            <div className="inline-block mt-3 px-4 py-1.5 rounded-full text-xs font-mono"
              style={{ background: "rgba(245,166,35,0.12)", color: "#f5a623", border: "1px solid rgba(245,166,35,0.25)" }}>
              ⌨️ Bijoy Ekattor · Avro · যেকোনো Unicode বাংলা কীবোর্ড সাপোর্টেড
            </div>
          </div>

          {/* WPM Speed Test */}
          <div className="mb-3">
            <button onClick={() => { setWpmPhase("setup"); setWpmTimeLeft(wpmDuration); setScreen("wpm-test"); }}
              className="w-full rounded-2xl p-5 text-left transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] relative overflow-hidden"
              style={{ background: "linear-gradient(135deg, #1a2a4a, #0f1e36)", border: "1.5px solid rgba(99,179,237,0.35)", boxShadow: "0 4px 30px rgba(99,179,237,0.08)" }}>
              <div className="absolute top-0 right-0 w-56 h-56 rounded-full opacity-[0.06] bg-blue-400 translate-x-20 -translate-y-20 pointer-events-none" />
              <div className="flex items-center gap-5">
                <div className="text-4xl">⚡</div>
                <div className="flex-1">
                  <div className="text-lg font-bold mb-0.5" style={{ color: "#63b3ed" }}>WPM স্পিড টেস্ট</div>
                  <div className="text-sm" style={{ color: "#718096" }}>রিয়েলটাইম স্ট্যান্ডার্ড WPM মাপুন · অগ্রগতির গ্রাফ দেখুন</div>
                </div>
                <div className="text-right shrink-0">
                  {wpmHistory.length > 0 ? (
                    <><div className="text-xl font-bold" style={{ color: "#63b3ed" }}>{Math.max(...wpmHistory.map(r => r.wpm))}</div>
                    <div className="text-xs" style={{ color: "#4a5568" }}>সেরা WPM</div></>
                  ) : (
                    <div className="text-xs px-3 py-1.5 rounded-lg" style={{ background: "rgba(99,179,237,0.12)", color: "#63b3ed" }}>নতুন →</div>
                  )}
                </div>
              </div>
            </button>
          </div>

          {/* Custom Text Practice */}
          <div className="mb-5">
            <button onClick={() => setScreen("custom-setup")}
              className="w-full rounded-2xl p-5 text-left transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] relative overflow-hidden"
              style={{ background: "linear-gradient(135deg, #0d2e1f, #0a2218)", border: "1.5px solid rgba(52,211,153,0.3)", boxShadow: "0 4px 30px rgba(52,211,153,0.06)" }}>
              <div className="absolute top-0 right-0 w-56 h-56 rounded-full opacity-[0.05] bg-emerald-400 translate-x-20 -translate-y-20 pointer-events-none" />
              <div className="flex items-center gap-5">
                <div className="text-4xl">📝</div>
                <div className="flex-1">
                  <div className="text-lg font-bold mb-0.5" style={{ color: "#34d399" }}>কাস্টম টেক্সট প্র্যাকটিস</div>
                  <div className="text-sm" style={{ color: "#4a7a6a" }}>নিজের প্যাসেজ পেস্ট করুন · সময় সেট করুন · ভুল বিশ্লেষণ দেখুন</div>
                </div>
                <div className="text-xs px-3 py-1.5 rounded-lg shrink-0" style={{ background: "rgba(52,211,153,0.1)", color: "#34d399" }}>
                  নতুন →
                </div>
              </div>
            </button>
          </div>

          {/* WPM Calculator */}
          <div className="mb-5">
            <button
              onClick={() => { setCalcResult(null); setScreen("wpm-calc"); }}
              className="w-full rounded-2xl p-5 text-left transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] relative overflow-hidden"
              style={{ background: "linear-gradient(135deg, #0d1f3c, #0a182e)", border: "1.5px solid rgba(99,179,237,0.22)", boxShadow: "0 4px 30px rgba(99,179,237,0.04)" }}
            >
              <div className="flex items-center gap-5">
                <div className="text-4xl">🧮</div>
                <div className="flex-1">
                  <div className="text-lg font-bold mb-0.5" style={{ color: "#90cdf4" }}>WPM Calculator</div>
                  <div className="text-sm" style={{ color: "#4a6a8a" }}>টেক্সট ও সময় দিন — WPM, অক্ষর, শব্দ গণনা করুন</div>
                </div>
                <div className="text-xs px-3 py-1.5 rounded-lg shrink-0" style={{ background: "rgba(99,179,237,0.08)", color: "#63b3ed" }}>
                  গণনা →
                </div>
              </div>
            </button>
          </div>

          {/* Divider */}
          <div className="flex items-center gap-3 mb-5">
            <div className="flex-1 h-px" style={{ background: "rgba(245,166,35,0.08)" }} />
            <span className="text-xs" style={{ color: "#4a3860" }}>অনুশীলন করুন</span>
            <div className="flex-1 h-px" style={{ background: "rgba(245,166,35,0.08)" }} />
          </div>

          {/* Level cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
            {(["easy", "medium", "hard"] as Difficulty[]).map(d => {
              const cfg = LEVEL_CONFIG[d]; const prog = progress[d];
              return (
                <button key={d} onClick={() => startLevel(d)}
                  className={`rounded-2xl p-6 text-left transition-all duration-200 hover:scale-[1.03] active:scale-[0.98] bg-gradient-to-br ${cfg.bg}`}
                  style={{ border: `1.5px solid ${cfg.border}` }}>
                  <div className="text-3xl mb-3">{cfg.emoji}</div>
                  <div className="text-xl font-bold mb-1" style={{ color: cfg.color }}>{cfg.label}</div>
                  <div className="text-sm mb-3" style={{ color: "#a89bc2" }}>{cfg.description}</div>
                  <div className="text-xs font-mono mb-3" style={{ color: "rgba(253,244,227,0.5)" }}>{WORDS_BY_LEVEL[d].length}+ শব্দ</div>
                  {prog && <div className="text-xs px-2 py-1 rounded-lg" style={{ background: "rgba(0,0,0,0.3)", color: cfg.color }}>সেরা: {prog.best} · মোট: {prog.attempts} চেষ্টা</div>}
                </button>
              );
            })}
          </div>

          {(["sentence"] as Difficulty[]).map(d => {
            const cfg = LEVEL_CONFIG[d]; const prog = progress[d];
            return (
              <button key={d} onClick={() => startLevel(d)}
                className={`w-full rounded-2xl p-5 text-left transition-all duration-200 hover:scale-[1.01] active:scale-[0.98] bg-gradient-to-br ${cfg.bg} mb-6`}
                style={{ border: `1.5px solid ${cfg.border}` }}>
                <div className="flex items-center gap-4">
                  <div className="text-3xl">{cfg.emoji}</div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xl font-bold mb-0.5" style={{ color: cfg.color }}>{cfg.label}</div>
                    <div className="text-sm" style={{ color: "#a89bc2" }}>{cfg.description}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono mb-1" style={{ color: "rgba(253,244,227,0.5)" }}>{WORDS_BY_LEVEL[d].length}+ বাক্য</div>
                    {prog && <div className="text-xs px-2 py-1 rounded-lg" style={{ background: "rgba(0,0,0,0.3)", color: cfg.color }}>সেরা: {prog.best} · মোট: {prog.attempts} চেষ্টা</div>}
                  </div>
                </div>
              </button>
            );
          })}

          <div className="rounded-xl p-4 text-sm" style={{ background: "rgba(45,26,90,0.5)", border: "1px solid rgba(245,166,35,0.1)", color: "#a89bc2" }}>
            <div className="font-semibold mb-2" style={{ color: "#fdf4e3" }}>⌨️ কীবোর্ড শর্টকাট</div>
            <div className="grid grid-cols-2 gap-1 text-xs">
              <span>সঠিক টাইপ → এমনিই এগিয়ে যাবে</span>
              <span><kbd className="px-1.5 py-0.5 rounded" style={{ background: "rgba(255,255,255,0.1)" }}>Enter</kbd> → ভুল গণনা হবে</span>
              <span><kbd className="px-1.5 py-0.5 rounded" style={{ background: "rgba(255,255,255,0.1)" }}>Tab</kbd> → এড়িয়ে যান</span>
              <span>Bijoy Ekattor Unicode মোডে কাজ করে</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── RESULT ────────────────────────────────────────���───────────────────────────
  if (screen === "result") {
    return (
      <div className="min-h-screen flex items-center justify-center p-4"
        style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', 'Hind Siliguri', sans-serif" }}>
        <div className="w-full max-w-md text-center">
          <div className="rounded-3xl p-10 mb-6"
            style={{ background: "linear-gradient(135deg, #1f1040, #2d1a5a)", border: "1.5px solid rgba(245,166,35,0.3)" }}>
            <div className="text-6xl mb-4">{accuracy >= 80 ? "🏆" : accuracy >= 50 ? "👏" : "💪"}</div>
            <h2 className="text-3xl font-bold mb-1" style={{ color: "#f5a623" }}>অভিনন্দন!</h2>
            <p className="mb-6" style={{ color: "#a89bc2" }}>{LEVEL_CONFIG[level].label} স্তর সম্পন্ন</p>
            <div className="grid grid-cols-3 gap-3 mb-8">
              <Stat label="সঠিক" value={score} color="#34d399" />
              <Stat label="নির্ভুলতা" value={`${accuracy}%`} color="#f5a623" />
              <Stat label="সেরা ধারা" value={bestStreak} color="#a78bfa" />
            </div>
            <div className="flex gap-3">
              <button onClick={() => startLevel(level)}
                className="flex-1 py-3.5 rounded-xl font-bold transition-all hover:opacity-90 active:scale-95"
                style={{ background: "#f5a623", color: "#12082a" }}>আবার খেলুন</button>
              <button onClick={() => setScreen("home")}
                className="flex-1 py-3.5 rounded-xl font-bold transition-all hover:opacity-80 active:scale-95"
                style={{ background: "rgba(45,26,90,0.8)", color: "#fdf4e3", border: "1px solid rgba(245,166,35,0.2)" }}>হোম</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── PRACTICE ──────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex flex-col items-center p-4 sm:p-6"
      style={{ background: "var(--background)", fontFamily: "'Baloo Da 2', 'Hind Siliguri', sans-serif" }}>
      <div className="w-full max-w-lg mt-3 mb-5">
        <div className="flex items-center justify-between mb-3">
          <button onClick={() => setScreen("home")} className="text-sm px-3 py-1 rounded-lg transition-all hover:opacity-70"
            style={{ color: "#a89bc2", background: "rgba(45,26,90,0.5)" }}>← হোম</button>
          <div className="text-sm font-semibold px-3 py-1 rounded-full"
            style={{ color: levelCfg.color, background: "rgba(0,0,0,0.3)", border: `1px solid ${levelCfg.border}` }}>
            {levelCfg.emoji} {levelCfg.label}
          </div>
          <div className="flex gap-3 text-sm">
            <span style={{ color: "#34d399" }}>✓ {score}</span>
            {streak >= 2 && <span style={{ color: "#f97316" }}>🔥 {streak}</span>}
            <span style={{ color: "#a89bc2" }}>{idx + 1}/{queue.length}</span>
          </div>
        </div>
        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.07)" }}>
          <div className="h-full rounded-full transition-all duration-500"
            style={{ width: `${wordProgress * 100}%`, background: `linear-gradient(90deg, ${levelCfg.color}, #e8473f)` }} />
        </div>
      </div>

      <div className={`w-full max-w-lg rounded-3xl mb-5 overflow-hidden transition-all duration-200 ${shake ? "animate-shake" : ""}`}
        style={{ border: `2px solid ${status === "correct" ? "#34d399" : status === "wrong" ? "#e8473f" : "rgba(245,166,35,0.15)"}`, boxShadow: status === "correct" ? "0 0 40px rgba(52,211,153,0.25)" : status === "wrong" ? "0 0 40px rgba(232,71,63,0.25)" : "0 8px 60px rgba(0,0,0,0.5)" }}>
        <div className={`bg-gradient-to-br ${CARD_PALETTES[paletteIdx]} relative flex flex-col items-center justify-center py-16 px-8`}>
          <div className="absolute top-0 right-0 w-48 h-48 rounded-full opacity-[0.07] bg-white translate-x-16 -translate-y-16 pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-32 h-32 rounded-full opacity-[0.07] bg-white -translate-x-10 translate-y-10 pointer-events-none" />
          <div className="absolute top-4 right-5 text-2xl">{status === "correct" && "✅"}{status === "wrong" && "❌"}</div>
          <div className="absolute top-4 left-5 text-xs font-mono px-2 py-0.5 rounded-full"
            style={{ background: "rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.4)" }}>#{idx + 1}</div>
          <div className="font-bold text-center leading-snug mb-5 select-none w-full px-2 break-words"
            style={{ color: "#fdf4e3", fontFamily: "'Hind Siliguri', sans-serif", textShadow: "0 4px 24px rgba(0,0,0,0.35)", fontSize: level === "sentence" ? "clamp(1.2rem, 4vw, 2rem)" : current.length <= 6 ? "clamp(3rem, 10vw, 6rem)" : current.length <= 12 ? "clamp(2rem, 7vw, 4rem)" : current.length <= 20 ? "clamp(1.5rem, 5vw, 2.75rem)" : "clamp(1.1rem, 3.5vw, 2rem)" }}>
            {current}
          </div>
          {level !== "sentence" && (
            <div className="flex flex-wrap gap-1.5 mt-1 justify-center">
              {current.split("").map((ch, i) => (
                <div key={i} className="w-2 h-2 rounded-full transition-all duration-150"
                  style={{ background: input[i] === ch ? "#34d399" : input[i] !== undefined ? "#e8473f" : "rgba(255,255,255,0.15)", transform: input[i] === ch ? "scale(1.3)" : "scale(1)" }} />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="w-full max-w-lg mb-4">
        <input ref={inputRef} value={input} onChange={handleChange} onKeyDown={handleKeyDown}
          disabled={status === "correct"} placeholder="এখানে টাইপ করুন..."
          autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
          className="w-full py-5 px-6 rounded-2xl text-3xl text-center outline-none transition-all duration-200"
          style={{ background: "rgba(45,26,90,0.8)", border: `2px solid ${status === "correct" ? "#34d399" : status === "wrong" ? "#e8473f" : input.length > 0 ? "rgba(245,166,35,0.45)" : "rgba(245,166,35,0.12)"}`, color: status === "correct" ? "#34d399" : status === "wrong" ? "#e8473f" : "#fdf4e3", fontFamily: "'Hind Siliguri', sans-serif", caretColor: "#f5a623" }} />
      </div>

      <div className="w-full max-w-lg flex gap-3 mb-6">
        <button onClick={handleSkip} className="flex-1 py-3 rounded-xl text-sm font-medium transition-all hover:opacity-70 active:scale-95"
          style={{ background: "rgba(45,26,90,0.6)", color: "#a89bc2", border: "1px solid rgba(245,166,35,0.1)" }}>এড়িয়ে যান (Tab)</button>
        <button onClick={() => setScreen("home")} className="px-5 py-3 rounded-xl text-sm font-medium transition-all hover:opacity-70 active:scale-95"
          style={{ background: "rgba(45,26,90,0.6)", color: "#a89bc2", border: "1px solid rgba(245,166,35,0.1)" }}>বন্ধ করুন</button>
      </div>

      <div className="w-full max-w-lg grid grid-cols-3 gap-3">
        <Stat label="সঠিক" value={score} color="#34d399" />
        <Stat label="নির্ভুলতা" value={attempts > 0 ? `${accuracy}%` : "—"} color="#f5a623" />
        <Stat label="সেরা ধারা" value={bestStreak || "—"} color="#a78bfa" />
      </div>

      <p className="mt-5 text-xs text-center" style={{ color: "#a89bc2" }}>
        সঠিক বানান টাইপ করলে এমনিতেই এগিয়ে যাবে · Enter → ভুল গণনা · Tab → এড়িয়ে যান
      </p>

      <style>{`
        @keyframes shake { 0%,100%{transform:translateX(0)} 20%{transform:translateX(-10px)} 40%{transform:translateX(10px)} 60%{transform:translateX(-7px)} 80%{transform:translateX(7px)} }
        .animate-shake { animation: shake 0.5s ease-in-out; }
        input::placeholder { color: rgba(168,155,194,0.45); }
      `}</style>
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <div className="rounded-xl py-3 px-2 text-center" style={{ background: "rgba(45,26,90,0.5)", border: "1px solid rgba(245,166,35,0.08)" }}>
      <div className="text-xl font-bold" style={{ color }}>{value}</div>
      <div className="text-xs mt-0.5" style={{ color: "#a89bc2", fontFamily: "'Hind Siliguri', sans-serif" }}>{label}</div>
    </div>
  );
}

function StatRow({ label, value, highlight, bad }: { label: string; value: string; highlight?: boolean; bad?: boolean }) {
  return (
    <>
      <div className="text-xs" style={{ color: "#6b5a8a" }}>{label}</div>
      <div className="text-sm font-semibold" style={{ color: bad ? "#e8473f" : highlight ? "#f5a623" : "#fdf4e3" }}>{value}</div>
    </>
  );
}
