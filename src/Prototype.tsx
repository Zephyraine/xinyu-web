import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChatBubbleIcon,
  ClockIcon,
  Cross2Icon,
  HomeIcon,
  ImageIcon,
  MagicWandIcon,
  MagnifyingGlassIcon,
  PaperPlaneIcon,
  Pencil1Icon,
  PersonIcon,
  PlusIcon,
  SpeakerLoudIcon,
  StarIcon,
} from "@radix-ui/react-icons";
import { BottomSheet, Carousel, MobileScroll } from "./mobile";
import {
  addMessage,
  buildApiMessages,
  buildRollingSummary,
  createConversation,
  deleteConversation,
  exportAll,
  getMessages,
  importAll,
  listConversations,
  updateConversation,
  type StoredChatMessage,
  type StoredConversation,
  type SupportNeed,
} from "./chatStore";

const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path}`;

const islands = [
  { name: "学业工作", eyebrow: "专注与秩序", landmark: "图书馆 · 钟楼 · 石阶", image: assetUrl("islands/academic-watercolor.webp") },
  { name: "身体健康", eyebrow: "呼吸与复原", landmark: "林间温泉 · 跑道 · 晨光树", image: assetUrl("islands/health-watercolor.webp") },
  { name: "休闲娱乐", eyebrow: "松弛与好奇", landmark: "玻璃凉亭 · 秋千 · 萤火草坡", image: assetUrl("islands/leisure-watercolor.webp") },
  { name: "关系", eyebrow: "连接与陪伴", landmark: "共享屋檐 · 长桌 · 临水栈桥", image: assetUrl("islands/relationships-watercolor.webp") },
  { name: "个人成长", eyebrow: "探索与方向", landmark: "灯塔 · 层叠花田 · 纪念碑", image: assetUrl("islands/growth-watercolor.webp") },
  { name: "财务管理", eyebrow: "规划与安心", landmark: "小市集 · 账本屋 · 货运码头", image: assetUrl("islands/finance-watercolor.webp") },
] as const;

const moods = [
  { id: "bright", label: "明媚", sprite: "base", spriteIndex: 0 },
  { id: "calm", label: "平静", sprite: "base", spriteIndex: 1 },
  { id: "warm", label: "温暖", sprite: "base", spriteIndex: 2 },
  { id: "sad", label: "伤心", sprite: "base", spriteIndex: 3 },
  { id: "anxious", label: "焦虑", sprite: "base", spriteIndex: 4 },
  { id: "angry", label: "愤怒", sprite: "extra", spriteIndex: 0 },
  { id: "fearful", label: "恐惧", sprite: "extra", spriteIndex: 1 },
  { id: "excited", label: "兴奋", sprite: "extra", spriteIndex: 2 },
] as const;

const suggestedTags = ["值得纪念", "需要处理", "灵感", "学习", "关系", "健康", "计划", "小确幸"];
type MoodId = (typeof moods)[number]["id"];
type Attachment = { name: string; type: string; dataUrl: string };
type Note = {
  id: string;
  island: number;
  text: string;
  mood: MoodId;
  createdAt: string;
  tags?: string[];
  images?: Attachment[];
  audio?: Attachment;
  feedback?: string;
  feedbackStatus?: "pending" | "error";
};
type StoredNote = Omit<Note, "mood"> & { mood: MoodId | "tired" };

type ViewId = "islands" | "assistant" | "relax";
type UserProfile = {
  name: string;
  stage: "高中" | "本科" | "研究生" | "其他";
};
const STORAGE_KEY = "xinyu-notes-v2";
const PROFILE_KEY = "xinyu-profile-v3";
const ACTIVE_CONVERSATION_KEY = "xinyu-active-conversation";
const SUMMARY_THRESHOLD = 30;

const OPENINGS: Record<SupportNeed, string> = {
  安放情绪: "嗯，先不用急着讲清楚。你现在身上哪儿最紧？",
  说出感受: "好，你说，我先听着。想到哪说到哪就行。",
  理清困扰: "行，我们慢慢捋。最近是哪个事一直卡在心里？",
  迈出一步: "好，不急着解决全部。先说一个你最想先动的小地方？",
};

const assistantImage = assetUrl("characters/xiaoyu-assistant.png");
const welcomeImage = assetUrl("characters/xiaoyu-welcome.png");
const sleepingImage = assetUrl("characters/xiaoyu-sleeping.png");
const chatApiUrl = import.meta.env.VITE_XINYU_CHAT_API_URL ?? "https://xinyu-chat-dtdvjgvahp.cn-shanghai.fcapp.run";
const supportNeeds: Array<{ id: SupportNeed; detail: string }> = [
  { id: "安放情绪", detail: "先慢下来，不急着讲清楚" },
  { id: "说出感受", detail: "先听我说，不急着给建议" },
  { id: "理清困扰", detail: "陪我看看事情为什么卡住" },
  { id: "迈出一步", detail: "一起找到一个能做到的小动作" },
];

function loadNotes(): Note[] {
  try {
    const current = window.localStorage.getItem(STORAGE_KEY);
    if (current) {
      return (JSON.parse(current) as StoredNote[]).map((note) => ({
        ...note,
        mood: note.mood === "tired" ? "sad" : note.mood,
        feedbackStatus: !note.feedback && note.feedbackStatus === "pending" ? "error" : note.feedbackStatus,
      }));
    }
    const legacy = window.localStorage.getItem("xinyu-notes-v1");
    return legacy
      ? (JSON.parse(legacy) as StoredNote[]).map((note) => ({
          ...note,
          mood: note.mood === "tired" ? "sad" : note.mood,
          feedbackStatus: !note.feedback && note.feedbackStatus === "pending" ? "error" : note.feedbackStatus,
        }))
      : [];
  } catch {
    return [];
  }
}

function loadProfile(): UserProfile | null {
  try {
    const saved = window.localStorage.getItem(PROFILE_KEY);
    return saved ? JSON.parse(saved) as UserProfile : null;
  } catch {
    return null;
  }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

function fileToDataUrl(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function optimizeImageAttachment(file: File): Promise<Attachment> {
  const bitmap = await createImageBitmap(file);
  const maxEdge = 1600;
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("image-canvas-unavailable");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error("image-compression-failed")), "image/webp", 0.8));
  return {
    name: file.name.replace(/\.[^.]+$/, "") + ".webp",
    type: "image/webp",
    dataUrl: await fileToDataUrl(blob),
  };
}

function MoodCloud({ source, index, compact = false }: { source: "base" | "extra"; index: number; compact?: boolean }) {
  const src = source === "base" ? assetUrl("moods/watercolor-cloud-moods.webp") : assetUrl("moods/watercolor-cloud-moods-extra.webp");
  return (
    <span className={`cloud-icon is-${source} ${compact ? "is-compact" : ""}`} aria-hidden="true">
      <img src={src} alt="" loading="lazy" decoding="async" style={{ left: `${index * -100}%` }} />
    </span>
  );
}

function NoteFeedback({ note, onRequest, compact = false }: { note: Note; onRequest: (note: Note) => void; compact?: boolean }) {
  const pending = !note.feedback && note.feedbackStatus === "pending";
  const failed = !note.feedback && note.feedbackStatus === "error";
  return (
    <div className={`note-feedback ${compact ? "is-compact" : ""}`}>
      <div className="note-feedback-head"><StarIcon /><span>心屿回应</span><small>AI</small></div>
      {pending ? <p className="note-feedback-pending">小屿正在读这段记录<i /><i /><i /></p>
        : note.feedback ? <p>{note.feedback}</p>
        : failed ? <p className="note-feedback-error">小屿刚才没接上话。<button type="button" onClick={(event) => { event.stopPropagation(); onRequest(note); }}>再试一次</button></p>
        : <p className="note-feedback-empty">还没有回应。<button type="button" onClick={(event) => { event.stopPropagation(); onRequest(note); }}>请小屿回应</button></p>}
      <p className="note-feedback-foot">由 AI 生成 · 仅基于这条记录</p>
    </div>
  );
}

export default function Prototype() {
  const savedProfile = useMemo(loadProfile, []);
  const [active, setActive] = useState(0);
  const [activeView, setActiveView] = useState<ViewId>("islands");
  const [composerOpen, setComposerOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [detailDeletePending, setDetailDeletePending] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(savedProfile);
  const [onboardingOpen, setOnboardingOpen] = useState(!savedProfile);
  const [arrivalPhase, setArrivalPhase] = useState<"sailing" | "form">("sailing");
  const [profileDraft, setProfileDraft] = useState<UserProfile>(savedProfile ?? { name: "", stage: "本科" });
  const [note, setNote] = useState("");
  const [mood, setMood] = useState<MoodId>("calm");
  const [tags, setTags] = useState<string[]>([]);
  const [customTag, setCustomTag] = useState("");
  const [images, setImages] = useState<Attachment[]>([]);
  const [audio, setAudio] = useState<Attachment | undefined>();
  const [notes, setNotes] = useState<Note[]>(loadNotes);
  const [query, setQuery] = useState("");
  const [recordSort, setRecordSort] = useState<"newest" | "oldest">("newest");
  const [recordIsland, setRecordIsland] = useState<"all" | number>("all");
  const [recordMood, setRecordMood] = useState<"all" | MoodId>("all");
  const [attachmentError, setAttachmentError] = useState("");
  const [storageError, setStorageError] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [flightMood, setFlightMood] = useState<MoodId | null>(null);
  const [assistantInput, setAssistantInput] = useState("");
  const [assistantThinking, setAssistantThinking] = useState(false);
  const [assistantMessages, setAssistantMessages] = useState<StoredChatMessage[]>([]);
  const [assistantNeed, setAssistantNeed] = useState<SupportNeed | null>(null);
  const [conversations, setConversations] = useState<StoredConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [conversationOpen, setConversationOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState("");
  const [chatError, setChatError] = useState("");
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const activeConversationRef = useRef<string | null>(null);
  const slideRefs = useRef<Array<HTMLElement | null>>([]);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recorderChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
      setStorageError("");
    } catch {
      setStorageError("本地空间不足，请删除部分大附件后重试。文字记录仍保留在当前页面。 ");
    }
  }, [notes]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const list = await listConversations();
        if (cancelled) return;
        setConversations(list);
        const savedId = window.localStorage.getItem(ACTIVE_CONVERSATION_KEY);
        if (!savedId) return;
        const conversation = list.find((item) => item.id === savedId);
        if (!conversation) return;
        const messages = await getMessages(savedId);
        if (cancelled) return;
        setActiveConversationId(savedId);
        setAssistantNeed(conversation.supportMode);
        setAssistantMessages(messages);
      } catch {
        // IndexedDB 不可用时退化为内存会话
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    activeConversationRef.current = activeConversationId;
  }, [activeConversationId]);

  useEffect(() => {
    if (!assistantNeed || activeView !== "assistant") return;
    const frame = window.requestAnimationFrame(() => {
      const scroll = document.querySelector<HTMLElement>(".mobile-scroll");
      if (scroll) scroll.scrollTop = scroll.scrollHeight;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [assistantMessages.length, assistantNeed, activeView]);

  useEffect(() => {
    if (!onboardingOpen || arrivalPhase !== "sailing") return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setArrivalPhase("form"), reducedMotion ? 350 : 2400);
    return () => window.clearTimeout(timer);
  }, [onboardingOpen, arrivalPhase]);

  useEffect(() => {
    const scroll = document.querySelector<HTMLElement>(".mobile-scroll");
    if (scroll) scroll.scrollTop = 0;
    return () => {
      if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
      recorderRef.current?.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".island-carousel");
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActive(Number((visible.target as HTMLElement).dataset.index ?? 0));
      },
      { root, threshold: [0.55, 0.72, 0.9] },
    );
    slideRefs.current.forEach((slide) => slide && observer.observe(slide));
    return () => observer.disconnect();
  }, []);

  const conversationList = useMemo(
    () => [...conversations].sort((a, b) => b.updatedAt - a.updatedAt),
    [conversations],
  );
  const activeNotes = useMemo(() => notes.filter((item) => item.island === active), [notes, active]);
  const latestNote = activeNotes[0];
  const filteredNotes = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return notes
      .filter((item) => recordIsland === "all" || item.island === recordIsland)
      .filter((item) => recordMood === "all" || item.mood === recordMood)
      .filter((item) => {
        if (!needle) return true;
        const moodLabel = moods.find((entry) => entry.id === item.mood)?.label ?? "";
        const searchable = [item.text, islands[item.island].name, moodLabel, ...(item.tags ?? [])].join(" ").toLowerCase();
        return searchable.includes(needle);
      })
      .sort((a, b) => recordSort === "newest"
        ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        : new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }, [notes, query, recordSort, recordIsland, recordMood]);

  const selectedNote = selectedNoteId ? notes.find((item) => item.id === selectedNoteId) ?? null : null;
  const selectedNoteMood = selectedNote ? moods.find((entry) => entry.id === selectedNote.mood) ?? moods[1] : moods[1];

  const openNote = (id: string) => {
    setDetailDeletePending(false);
    setSelectedNoteId(id);
  };

  const closeNote = () => {
    setSelectedNoteId(null);
    setDetailDeletePending(false);
  };

  const goTo = (index: number) => {
    const next = Math.max(0, Math.min(islands.length - 1, index));
    const track = document.querySelector<HTMLElement>(".island-carousel");
    if (track) track.scrollTo({ left: next * track.clientWidth, behavior: "smooth" });
    setActive(next);
  };

  const toggleTag = (tag: string) => setTags((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag].slice(0, 6));
  const addCustomTag = () => {
    const value = customTag.trim().replace(/^#/, "");
    if (!value) return;
    if (!tags.includes(value)) setTags((current) => [...current, value].slice(0, 6));
    setCustomTag("");
  };

  const addImages = async (files: FileList | null) => {
    if (!files) return;
    setAttachmentError("");
    const available = Math.max(0, 3 - images.length);
    const selected = Array.from(files).slice(0, available);
    const oversized = selected.find((file) => file.size > 10 * 1024 * 1024);
    if (oversized) {
      setAttachmentError("单张原图请控制在 10MB 以内，最多上传 3 张。 ");
      return;
    }
    try {
      const next = await Promise.all(selected.map(optimizeImageAttachment));
      setImages((current) => [...current, ...next].slice(0, 3));
    } catch {
      setAttachmentError("图片处理失败，请更换图片后重试。 ");
    }
  };

  const addAudioFile = async (file?: File) => {
    if (!file) return;
    setAttachmentError("");
    if (file.size > 3 * 1024 * 1024) {
      setAttachmentError("语音文件请控制在 3MB 以内。 ");
      return;
    }
    setAudio({ name: file.name, type: file.type || "audio/webm", dataUrl: await fileToDataUrl(file) });
  };

  const startRecording = async () => {
    setAttachmentError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorderChunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size) recorderChunksRef.current.push(event.data); };
      recorder.onstop = async () => {
        const blob = new Blob(recorderChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size > 3 * 1024 * 1024) setAttachmentError("录音超过 3MB，请缩短后重新录制。 ");
        else setAudio({ name: `心屿录音-${Date.now()}.webm`, type: blob.type, dataUrl: await fileToDataUrl(blob) });
        stream.getTracks().forEach((track) => track.stop());
      };
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => setRecordSeconds((current) => current + 1), 1000);
    } catch {
      setAttachmentError("未能使用麦克风，请允许录音权限或改为上传语音文件。 ");
    }
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    setRecording(false);
    if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
    recordTimerRef.current = null;
  };

  const resetComposer = () => {
    setNote("");
    setTags([]);
    setCustomTag("");
    setImages([]);
    setAudio(undefined);
    setAttachmentError("");
  };

  const requestNoteFeedback = async (note: Note) => {
    if (note.feedbackStatus === "pending") return;
    const moodLabel = moods.find((entry) => entry.id === note.mood)?.label ?? "此刻";
    const content = note.text.trim();
    const attachmentNote = content
      ? ""
      : note.images?.length && note.audio
        ? "（这次只放了图片和语音）"
        : note.images?.length
          ? "（这次只放了一张图片）"
          : note.audio
            ? "（这次只放了一段语音）"
            : "";
    const prompt = `我刚刚在「${islands[note.island].name}」岛留下了一条记录。\n心情：${moodLabel}\n${content ? `内容：${content}` : attachmentNote}\n\n请以小屿的口吻回应这条记录：先接住我的感受，再给我一个很小、今天就能做的动作。不要分析我，不要下诊断，不要提“记录”“文本”这些词。`;

    setNotes((current) => current.map((item) => item.id === note.id ? { ...item, feedback: undefined, feedbackStatus: "pending" } : item));

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 25000);
    try {
      const response = await fetch(chatApiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          nickname: profile?.name || "同学",
          stage: profile?.stage === "高中" ? "高中后期" : profile?.stage,
          supportMode: "说出感受",
          messages: [{ role: "user", content: prompt }],
        }),
      });
      const result = await response.json() as { reply?: string; error?: string };
      if (!response.ok || !result.reply) throw new Error(result.error || "小屿暂时没有回应");
      const reply = result.reply;
      setNotes((current) => current.map((item) => item.id === note.id ? { ...item, feedback: reply, feedbackStatus: undefined } : item));
    } catch {
      setNotes((current) => current.map((item) => item.id === note.id ? { ...item, feedbackStatus: "error" } : item));
    } finally {
      window.clearTimeout(timeout);
    }
  };

  const saveNote = () => {
    if (!note.trim() && !images.length && !audio) return;
    const id = crypto.randomUUID();
    const nextNote: Note = { id, island: active, text: note.trim(), mood, createdAt: new Date().toISOString(), tags, images, audio, feedbackStatus: "pending" };
    setNotes((current) => [nextNote, ...current]);
    setComposerOpen(false);
    setFlightMood(mood);
    window.setTimeout(() => setFlightMood(null), 3000);
    void requestNoteFeedback(nextNote);
    resetComposer();
  };

  const deleteNote = (id: string) => {
    setNotes((current) => current.filter((item) => item.id !== id));
    if (selectedNoteId === id) closeNote();
  };
  const flightCloud = flightMood ? moods.find((item) => item.id === flightMood) : undefined;

  const changeView = (view: ViewId) => {
    setActiveView(view);
    const scroll = document.querySelector<HTMLElement>(".mobile-scroll");
    if (scroll) scroll.scrollTo({ top: 0, behavior: "smooth" });
  };

  const saveProfile = () => {
    const next = { ...profileDraft, name: profileDraft.name.trim() };
    if (!next.name) return;
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
    setProfile(next);
    setProfileDraft(next);
    setAssistantMessages([]);
    setAssistantNeed(null);
    setActiveConversationId(null);
    window.localStorage.removeItem(ACTIVE_CONVERSATION_KEY);
    setOnboardingOpen(false);
  };

  const chooseAssistantNeed = async (need: SupportNeed) => {
    const now = Date.now();
    const conversation: StoredConversation = {
      id: crypto.randomUUID(),
      title: "新对话",
      supportMode: need,
      createdAt: now,
      updatedAt: now,
      lastPreview: OPENINGS[need],
      summary: "",
      summaryUpToSeq: 0,
    };
    const opening: StoredChatMessage = {
      id: crypto.randomUUID(),
      conversationId: conversation.id,
      seq: 0,
      role: "assistant",
      text: OPENINGS[need],
      createdAt: now,
    };
    setAssistantNeed(need);
    setAssistantMessages([opening]);
    setActiveConversationId(conversation.id);
    setChatError("");
    setConversations((current) => [conversation, ...current]);
    window.localStorage.setItem(ACTIVE_CONVERSATION_KEY, conversation.id);
    try {
      await createConversation(conversation);
      await addMessage(opening);
    } catch {
      setChatError("本地存储不可用，本次对话不会保存。");
    }
  };

  const startNewConversation = () => {
    setActiveConversationId(null);
    setAssistantNeed(null);
    setAssistantMessages([]);
    setAssistantInput("");
    setAssistantThinking(false);
    setConversationOpen(false);
    setChatError("");
    window.localStorage.removeItem(ACTIVE_CONVERSATION_KEY);
  };

  const openConversation = async (conversationId: string) => {
    const conversation = conversations.find((item) => item.id === conversationId);
    if (!conversation) return;
    try {
      const messages = await getMessages(conversationId);
      setActiveConversationId(conversationId);
      setAssistantNeed(conversation.supportMode);
      setAssistantMessages(messages);
      setAssistantInput("");
      setAssistantThinking(false);
      setConversationOpen(false);
      setChatError("");
      window.localStorage.setItem(ACTIVE_CONVERSATION_KEY, conversationId);
    } catch {
      setChatError("读取对话失败，请稍后再试。");
    }
  };

  const renameConversation = async (conversationId: string) => {
    const conversation = conversations.find((item) => item.id === conversationId);
    if (!conversation) return;
    const title = renameDraft.trim();
    if (!title) return;
    const updated = { ...conversation, title: title.slice(0, 24), updatedAt: Date.now() };
    setConversations((current) => current.map((item) => item.id === updated.id ? updated : item));
    setRenamingId(null);
    try {
      await updateConversation(updated);
    } catch {
      setChatError("重命名没有保存成功。");
    }
  };

  const confirmDeleteConversation = async (conversationId: string) => {
    setConversations((current) => current.filter((item) => item.id !== conversationId));
    setDeletingId(null);
    if (activeConversationId === conversationId) startNewConversation();
    try {
      await deleteConversation(conversationId);
    } catch {
      setChatError("删除没有保存成功。");
    }
  };

  const exportChats = async () => {
    try {
      const data = await exportAll();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `xinyu-chats-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setImportStatus(`已导出 ${data.conversations.length} 个对话、${data.messages.length} 条消息。`);
    } catch {
      setImportStatus("导出失败，请稍后再试。");
    }
  };

  const importChats = async (file?: File) => {
    if (!file) return;
    try {
      const text = await file.text();
      const result = await importAll(JSON.parse(text));
      const list = await listConversations();
      setConversations(list);
      setImportStatus(`导入完成：${result.conversations} 个对话、${result.messages} 条消息。`);
    } catch (error) {
      setImportStatus(error instanceof Error ? error.message : "导入失败，请检查文件。");
    }
  };

  const sendAssistantMessage = async () => {
    const text = assistantInput.trim();
    if (!text || assistantThinking || !assistantNeed || !activeConversationId) return;
    const conversation = conversations.find((item) => item.id === activeConversationId);
    if (!conversation) return;

    const lastSeq = assistantMessages.reduce((max, message) => Math.max(max, message.seq), 0);
    const userMessage: StoredChatMessage = {
      id: crypto.randomUUID(),
      conversationId: conversation.id,
      seq: lastSeq + 1,
      role: "user",
      text,
      createdAt: Date.now(),
    };
    const nextMessages = [...assistantMessages, userMessage];
    const baseConversation: StoredConversation = {
      ...conversation,
      title: conversation.title === "新对话" ? text.slice(0, 16) : conversation.title,
      lastPreview: text.slice(0, 40),
      updatedAt: Date.now(),
    };

    setAssistantMessages(nextMessages);
    setAssistantInput("");
    setAssistantThinking(true);
    setConversations((current) => current.map((item) => item.id === baseConversation.id ? baseConversation : item));
    void addMessage(userMessage).catch(() => {});
    void updateConversation(baseConversation).catch(() => {});

    try {
      const response = await fetch(chatApiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: profile?.name || "同学",
          stage: profile?.stage === "高中" ? "高中后期" : profile?.stage,
          supportMode: assistantNeed,
          messages: buildApiMessages(nextMessages, conversation.summary || ""),
        }),
      });
      const result = await response.json() as { reply?: string; error?: string };
      if (!response.ok || !result.reply) throw new Error(result.error || "小屿暂时没有回应");

      const assistantMessage: StoredChatMessage = {
        id: crypto.randomUUID(),
        conversationId: conversation.id,
        seq: userMessage.seq + 1,
        role: "assistant",
        text: result.reply,
        createdAt: Date.now(),
      };
      const withReply = [...nextMessages, assistantMessage];
      const repliedConversation: StoredConversation = {
        ...baseConversation,
        lastPreview: result.reply.slice(0, 40),
        updatedAt: Date.now(),
      };
      if (activeConversationRef.current === conversation.id) setAssistantMessages(withReply);
      setConversations((current) => current.map((item) => item.id === repliedConversation.id ? repliedConversation : item));
      void addMessage(assistantMessage).catch(() => {});
      void updateConversation(repliedConversation).catch(() => {});

      if (withReply.length > SUMMARY_THRESHOLD) {
        const cutoff = withReply.length - 12;
        const older = withReply
          .slice(0, cutoff)
          .filter((message) => message.seq > (conversation.summaryUpToSeq || 0));
        if (older.length > 0) {
          const summary = buildRollingSummary(conversation.summary || "", older);
          const summarizedConversation: StoredConversation = {
            ...repliedConversation,
            summary,
            summaryUpToSeq: older[older.length - 1].seq,
          };
          setConversations((current) => current.map((item) => item.id === summarizedConversation.id ? summarizedConversation : item));
          void updateConversation(summarizedConversation).catch(() => {});
        }
      }
    } catch (error) {
      const errorMessage: StoredChatMessage = {
        id: crypto.randomUUID(),
        conversationId: conversation.id,
        seq: userMessage.seq + 1,
        role: "assistant",
        text: error instanceof Error && error.message !== "Failed to fetch"
          ? error.message
          : "连接暂时有些不稳定。你刚才的话还在这里，可以稍后再试一次。",
        createdAt: Date.now(),
      };
      const withError = [...nextMessages, errorMessage];
      const errorConversation: StoredConversation = {
        ...baseConversation,
        lastPreview: errorMessage.text.slice(0, 40),
        updatedAt: Date.now(),
      };
      if (activeConversationRef.current === conversation.id) setAssistantMessages(withError);
      setConversations((current) => current.map((item) => item.id === errorConversation.id ? errorConversation : item));
      void addMessage(errorMessage).catch(() => {});
      void updateConversation(errorConversation).catch(() => {});
    } finally {
      if (activeConversationRef.current === conversation.id) setAssistantThinking(false);
    }
  };

  if (onboardingOpen) {
    return <MobileScroll className="app-screen arrival-screen">
      <main className={`arrival-gate is-${arrivalPhase}`} aria-label="进入心屿">
        <div className="arrival-sky" aria-hidden="true"><i /><i /><i /></div>
        <img className="arrival-island" src={islands[0].image} alt="远处的心屿" width="960" height="640" decoding="async" fetchPriority="high" />
        <div className="arrival-caption" aria-live="polite"><span>心屿正在向你靠近</span><i /><i /><i /></div>

        {arrivalPhase === "form" ? <section className="arrival-form-card" role="dialog" aria-modal="true" aria-labelledby="arrival-form-title">
          <img src={welcomeImage} alt="小屿在岸边欢迎你" width="180" height="180" decoding="async" fetchPriority="high" />
          <div className="arrival-form-copy"><h1 id="arrival-form-title">欢迎上岛</h1><p>告诉小屿怎么称呼你。</p></div>
          <div className="onboarding-form">
            <label htmlFor="profile-name">你的昵称</label>
            <input id="profile-name" value={profileDraft.name} onChange={(event) => setProfileDraft((current) => ({ ...current, name: event.target.value }))} placeholder="输入昵称" maxLength={12} autoFocus />
            <label htmlFor="profile-stage">现在的学习阶段</label>
            <select id="profile-stage" value={profileDraft.stage} onChange={(event) => setProfileDraft((current) => ({ ...current, stage: event.target.value as UserProfile["stage"] }))}>
              <option>高中</option><option>本科</option><option>研究生</option><option>其他</option>
            </select>
            <button className="onboarding-submit" onClick={saveProfile} disabled={!profileDraft.name.trim()}>进入我的心屿</button>
          </div>
        </section> : null}
      </main>
    </MobileScroll>;
  }

  return (
        <>
<MobileScroll className="app-screen">
      <main className={`xinyu-shell view-${activeView}`} aria-label="心屿">
        <header className="topbar">
          <button className="brand-mark" aria-label="回到岛屿" onClick={() => { changeView("islands"); goTo(0); }}>心屿</button>
          {activeView === "islands" ? <button className="daylight" onClick={() => setTimelineOpen(true)}><ClockIcon /> 记录</button> : <span className="view-title">{activeView === "assistant" ? "小屿" : "放松一下"}</span>}
          <button className="profile-orbit" aria-label="个人概览" onClick={() => setProfileOpen(true)}><PersonIcon /></button>
        </header>

        {activeView === "islands" ? <>
          <section className="hero-copy" aria-live="polite"><p>{islands[active].eyebrow}</p><h1>{islands[active].name}</h1><div className="title-rule" /></section>

          <Carousel className="island-carousel" contentClassName="island-track" ariaLabel="六座心屿，横向滑动切换">
            {islands.map((island, index) => (
              <article className="island-slide is-ready" data-index={index} key={island.name} ref={(node) => { slideRefs.current[index] = node; }} aria-label={`${island.name}岛`}>
                <div className="island-art-wrap"><img src={island.image} alt={`${island.name}水彩悬浮岛，主要场景为${island.landmark}`} loading="eager" decoding="async" fetchPriority="high" /></div>
              </article>
            ))}
          </Carousel>

          <section className="island-controls" aria-label="岛屿切换">
            <button onClick={() => goTo(active - 1)} disabled={active === 0} aria-label="上一座岛"><ChevronLeftIcon /></button>
            <div className="dot-nav">{islands.map((island, index) => <button key={island.name} className={index === active ? "is-active" : ""} aria-label={`切换到${island.name}岛`} aria-current={index === active ? "true" : undefined} onClick={() => goTo(index)} />)}</div>
            <button onClick={() => goTo(active + 1)} disabled={active === islands.length - 1} aria-label="下一座岛"><ChevronRightIcon /></button>
          </section>

          <section className="memory-entry">
            <button className="entry-copy" onClick={() => setTimelineOpen(true)}><span>{activeNotes.length ? `${activeNotes.length} 条岛上记录` : "今天的片刻"}</span><p>{latestNote?.text || (latestNote ? "一段带附件的记录" : "写下一件想被记住的小事")}</p></button>
            <button className="primary-entry" onClick={() => setComposerOpen(true)}><PlusIcon /> 留下一件事</button>
          </section>

        </> : null}

        {activeView === "assistant" ? <section className="assistant-page" aria-label="小屿智能助手">
          <div className="assistant-toolbar">
            <button type="button" onClick={() => setConversationOpen(true)}>对话记录</button>
            {assistantNeed ? <button type="button" onClick={startNewConversation}>新对话</button> : null}
          </div>
          {chatError ? <p className="chat-note">{chatError}</p> : null}
          <header className={`assistant-hero ${assistantNeed ? "is-compact" : ""}`}>
            <img src={assistantImage} alt="小屿智能助手" width="152" height="152" loading="eager" decoding="async" fetchPriority="high" />
            <div><h1>{assistantNeed ? `${profile?.name || "你"}，我在听` : `${profile?.name || "你"}，此刻你更需要什么？`}</h1><p>{assistantNeed ? `当前：${assistantNeed}` : "不用想得太复杂，选一个最接近现在的就好。"}</p></div>
          </header>
          {!assistantNeed ? <div className="assistant-needs" aria-label="选择此刻的需要">
            {supportNeeds.map((need) => <button key={need.id} onClick={() => { void chooseAssistantNeed(need.id); }}><strong>{need.id}</strong><span>{need.detail}</span></button>)}
          </div> : <button className="change-support-need" onClick={startNewConversation}>换一种陪伴方式</button>}
          {assistantNeed ? <div className="chat-thread" aria-live="polite">
            {assistantMessages.map((message) => <article key={message.id} className={`chat-message is-${message.role}`}>
              {message.role === "assistant" ? <img src={assistantImage} alt="" width="50" height="50" /> : null}<p>{message.text}</p>
            </article>)}
            {assistantThinking ? <article className="chat-message is-assistant"><img src={assistantImage} alt="" width="50" height="50" /><p className="thinking-copy"><i /><i /><i />小屿正在听</p></article> : null}
          </div> : null}
          {assistantNeed ? <form className="assistant-composer" onSubmit={(event) => { event.preventDefault(); void sendAssistantMessage(); }}>
            <textarea value={assistantInput} onChange={(event) => setAssistantInput(event.target.value)} placeholder="把此刻最想说的一句话留给小屿……" maxLength={400} rows={2} />
            <button type="submit" disabled={!assistantInput.trim() || assistantThinking} aria-label="发送给小屿"><PaperPlaneIcon /></button>
          </form> : null}
        </section> : null}

        {activeView === "relax" ? <section className="relax-page coming-soon-page" aria-label="疗愈小游戏敬请期待">
          <div className="sleeping-scene" aria-hidden="true"><i /><i /><i /></div>
          <img className="sleeping-xiaoyu" src={sleepingImage} alt="抱着心光休眠的小屿" width="640" height="640" loading="eager" decoding="async" fetchPriority="high" />
          <div className="coming-soon-copy"><span>小屿正在准备新的放松空间</span><h1>疗愈小岛<br />敬请期待</h1></div>
          
        </section> : null}

        

        {flightCloud ? <div className="success-flight" role="status" aria-label="记录保存成功"><MoodCloud source={flightCloud.sprite} index={flightCloud.spriteIndex} /></div> : null}
      </main>

      <BottomSheet open={composerOpen} onOpenChange={setComposerOpen} title="留在这座岛上" description={`记录会保存在「${islands[active].name}」岛和当前浏览器中。`} snap={0.88}>
        <div className="composer-body rich-composer">
          <section><label htmlFor="island-note">这一刻，你想记住什么？</label><div className="note-field"><Pencil1Icon /><textarea id="island-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="今天发生了什么？" maxLength={500} autoFocus /></div><div className="composer-meta"><span>{note.length}/500</span><span>内容仅保存在本机</span></div></section>

          <section><label>此刻的感受</label><Carousel className="mood-picker" contentClassName="mood-picker-track" ariaLabel="选择此刻的感受，左右滑动查看更多">{moods.map((item) => <button key={item.id} className={mood === item.id ? "is-selected" : ""} onClick={() => setMood(item.id)}><MoodCloud source={item.sprite} index={item.spriteIndex} /><small>{item.label}</small></button>)}</Carousel></section>

          <section><label>添加图片或语音</label><div className="attachment-actions"><button onClick={() => imageInputRef.current?.click()}><ImageIcon />图片 <small>{images.length}/3 · 单张≤10MB</small></button><button onClick={() => audioInputRef.current?.click()}><SpeakerLoudIcon />上传语音</button><button className={recording ? "is-recording" : ""} onClick={recording ? stopRecording : startRecording}><span className="record-dot" />{recording ? `停止 ${recordSeconds}s` : "直接录音"}</button></div><input ref={imageInputRef} hidden type="file" accept="image/*" multiple onChange={(event) => { void addImages(event.target.files); event.target.value = ""; }} /><input ref={audioInputRef} hidden type="file" accept="audio/*" onChange={(event) => { void addAudioFile(event.target.files?.[0]); event.target.value = ""; }} />
            {images.length ? <div className="image-previews">{images.map((image, index) => <figure key={`${image.name}-${index}`}><img src={image.dataUrl} alt={image.name} /><button aria-label={`移除${image.name}`} onClick={() => setImages((current) => current.filter((_, itemIndex) => itemIndex !== index))}><Cross2Icon /></button></figure>)}</div> : null}
            {audio ? <div className="audio-preview"><SpeakerLoudIcon /><div><strong>{audio.name}</strong><audio controls src={audio.dataUrl} /></div><button aria-label="移除语音" onClick={() => setAudio(undefined)}><Cross2Icon /></button></div> : null}
          </section>

          <section><label>添加标签，方便以后查找</label><div className="tag-cloud">{suggestedTags.map((tag) => <button key={tag} className={tags.includes(tag) ? "is-selected" : ""} onClick={() => toggleTag(tag)}>#{tag}</button>)}</div><div className="custom-tag"><span>#</span><input value={customTag} onChange={(event) => setCustomTag(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addCustomTag(); } }} placeholder="自定义标签" maxLength={12} /><button onClick={addCustomTag}>添加</button></div>{tags.length ? <div className="selected-tags">{tags.map((tag) => <button key={tag} onClick={() => toggleTag(tag)}>#{tag}<Cross2Icon /></button>)}</div> : null}</section>

          {attachmentError || storageError ? <p className="form-error">{attachmentError || storageError}</p> : null}
          <p className="composer-ai-note">保存后，小屿会读一遍并回应；这段文字会用于生成回复。</p>
          <button className="composer-final-save" onClick={saveNote} disabled={!note.trim() && !images.length && !audio}>
            <span>{!note.trim() && !images.length && !audio ? "写文字或添加附件后即可保存" : `保存到「${islands[active].name}」`}</span>
            <strong>保存记录</strong>
          </button>
        </div>
      </BottomSheet>

      <BottomSheet open={timelineOpen} onOpenChange={setTimelineOpen} title="记录" description={notes.length ? `共 ${notes.length} 条` : "还没有留下记录"} snap={0.9}>
        <div className="record-tools">
          <div className="timeline-tools"><MagnifyingGlassIcon /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索内容、标签或关键词" />{query ? <button aria-label="清除搜索" onClick={() => setQuery("")}><Cross2Icon /></button> : null}</div>
          <div className="record-filters">
            <label><span>时间</span><select value={recordSort} onChange={(event) => setRecordSort(event.target.value as "newest" | "oldest")}><option value="newest">最新在前</option><option value="oldest">最早在前</option></select></label>
            <label><span>岛屿</span><select value={recordIsland} onChange={(event) => setRecordIsland(event.target.value === "all" ? "all" : Number(event.target.value))}><option value="all">全部岛屿</option>{islands.map((island, index) => <option key={island.name} value={index}>{island.name}</option>)}</select></label>
            <label><span>心情</span><select value={recordMood} onChange={(event) => setRecordMood(event.target.value as "all" | MoodId)}><option value="all">全部心情</option>{moods.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          </div>
        </div>
        <div className="timeline-list">
          {filteredNotes.length ? filteredNotes.map((item) => {
            const itemMood = moods.find((entry) => entry.id === item.mood) ?? moods[1];
            return <article
              className="timeline-note"
              key={item.id}
              onClick={(event) => {
                const target = event.target as HTMLElement;
                if (target.closest("button, audio, a")) return;
                openNote(item.id);
              }}
            >
              <div className="timeline-meta"><MoodCloud source={itemMood.sprite} index={itemMood.spriteIndex} compact />{islands[item.island].name}<time>{formatDate(item.createdAt)}</time></div>
              {item.text ? <p>{item.text}</p> : null}
              {item.tags?.length ? <div className="note-tags">{item.tags.map((tag) => <span key={tag}>#{tag}</span>)}</div> : null}
              {item.images?.length ? <div className="note-images">{item.images.map((image, index) => <img key={`${image.name}-${index}`} src={image.dataUrl} alt={image.name} />)}</div> : null}
              {item.audio ? <audio className="note-audio" controls src={item.audio.dataUrl} /> : null}
              <NoteFeedback note={item} onRequest={(note) => { void requestNoteFeedback(note); }} compact />
              <div className="timeline-note-actions">
                <button type="button" onClick={(event) => { event.stopPropagation(); openNote(item.id); }}>查看</button>
                <button type="button" onClick={(event) => { event.stopPropagation(); deleteNote(item.id); }}>删除</button>
              </div>
            </article>;
          }) : <div className="empty-state"><ClockIcon /><p>{query || recordIsland !== "all" || recordMood !== "all" ? "没有找到相关记录" : "还没有记录"}</p><span>{query || recordIsland !== "all" || recordMood !== "all" ? "换个筛选条件试试。" : "从一件很小的事开始就好。"}</span></div>}
        </div>
      </BottomSheet>

      <BottomSheet open={Boolean(selectedNote)} onOpenChange={(open) => { if (!open) closeNote(); }} title="记录详情" description="这一页，慢慢看。" snap={0.92}>
        {selectedNote ? <div className="note-detail">
          <div className="note-detail-head">
            <div className="note-detail-mood">
              <MoodCloud source={selectedNoteMood.sprite} index={selectedNoteMood.spriteIndex} />
              <div><strong>{selectedNoteMood.label}</strong><span>{islands[selectedNote.island].name}</span></div>
            </div>
            <time>{formatDate(selectedNote.createdAt)}</time>
          </div>
          {selectedNote.text ? <p className="note-detail-text">{selectedNote.text}</p> : null}
          {selectedNote.images?.length ? <div className="note-detail-images">{selectedNote.images.map((image, index) => <img key={`${image.name}-${index}`} src={image.dataUrl} alt={image.name} />)}</div> : null}
          {selectedNote.audio ? <div className="note-detail-audio"><SpeakerLoudIcon /><audio controls src={selectedNote.audio.dataUrl} /></div> : null}
          {selectedNote.tags?.length ? <div className="note-tags">{selectedNote.tags.map((tag) => <span key={tag}>#{tag}</span>)}</div> : null}
          <NoteFeedback note={selectedNote} onRequest={(note) => { void requestNoteFeedback(note); }} />
          <div className="note-detail-actions">
            {detailDeletePending
              ? <div className="note-detail-confirm"><span>删除这条记录？</span><button type="button" onClick={() => deleteNote(selectedNote.id)}>删除</button><button type="button" onClick={() => setDetailDeletePending(false)}>取消</button></div>
              : <button type="button" onClick={() => setDetailDeletePending(true)}>删除这条记录</button>}
          </div>
        </div> : null}
      </BottomSheet>

      <BottomSheet open={profileOpen} onOpenChange={setProfileOpen} title="我的心屿" description="六座岛记录着生活不同方向的变化。" snap={0.72}><div className="profile-summary">
        <div className="profile-card"><img src={assistantImage} alt="小屿" width="72" height="72" /><div><small>{profile?.stage ?? "在校青年"}</small><strong>{profile?.name || "还没有设置称呼"}</strong><span>每次对话前选择此刻需要</span></div><button onClick={() => { setProfileOpen(false); setArrivalPhase("form"); setOnboardingOpen(true); }}>修改</button></div>
        <div className="total-memory"><strong>{notes.length}</strong><span>全部记录</span></div><div className="island-stats">{islands.map((island, index) => <button key={island.name} onClick={() => { setProfileOpen(false); changeView("islands"); goTo(index); }}><span>{island.name}</span><strong>{notes.filter((item) => item.island === index).length}</strong></button>)}</div>
      </div></BottomSheet>

      <BottomSheet open={conversationOpen} onOpenChange={setConversationOpen} title="对话记录" description={conversationList.length ? `共 ${conversationList.length} 个对话` : "还没有对话"} snap={0.9}>
        <div className="conversation-body">
          <div className="conversation-tools">
            <button type="button" onClick={startNewConversation}><PlusIcon /> 新对话</button>
            <button type="button" onClick={() => { void exportChats(); }}>导出</button>
            <button type="button" onClick={() => importInputRef.current?.click()}>导入</button>
            <input ref={importInputRef} hidden type="file" accept="application/json,.json" onChange={(event) => { void importChats(event.target.files?.[0]); event.target.value = ""; }} />
          </div>
          {importStatus ? <p className="conversation-status">{importStatus}</p> : null}
          <div className="conversation-list">
            {conversationList.length ? conversationList.map((conversation) => (
              <article className={`conversation-item ${conversation.id === activeConversationId ? "is-active" : ""}`} key={conversation.id}>
                <button type="button" className="conversation-main" onClick={() => { void openConversation(conversation.id); }}>
                  <strong>{conversation.title}</strong>
                  <span>{conversation.lastPreview || "还没有消息"}</span>
                  <time>{formatDate(new Date(conversation.updatedAt).toISOString())}</time>
                </button>
                <div className="conversation-row-actions">
                  <button type="button" onClick={() => { setRenamingId(conversation.id); setRenameDraft(conversation.title); }}>重命名</button>
                  <button type="button" onClick={() => setDeletingId(conversation.id)}>删除</button>
                </div>
                {renamingId === conversation.id ? <form className="conversation-rename" onSubmit={(event) => { event.preventDefault(); void renameConversation(conversation.id); }}>
                  <input autoFocus value={renameDraft} onChange={(event) => setRenameDraft(event.target.value)} maxLength={24} />
                  <button type="submit">保存</button>
                  <button type="button" onClick={() => setRenamingId(null)}>取消</button>
                </form> : null}
                {deletingId === conversation.id ? <div className="conversation-confirm">
                  <span>删除这个对话？</span>
                  <button type="button" onClick={() => { void confirmDeleteConversation(conversation.id); }}>删除</button>
                  <button type="button" onClick={() => setDeletingId(null)}>取消</button>
                </div> : null}
              </article>
            )) : <div className="conversation-empty"><p>还没有对话</p><span>选一种陪伴方式，开始和小屿聊聊。</span></div>}
          </div>
        </div>
      </BottomSheet>
    </MobileScroll>

<nav className="bottom-nav" aria-label="主要功能">
          <button className={activeView === "islands" && !timelineOpen && !profileOpen ? "is-current" : ""} onClick={() => changeView("islands")}><HomeIcon /><span>岛屿</span></button>
          <button className={timelineOpen ? "is-current" : ""} onClick={() => setTimelineOpen(true)}><ClockIcon /><span>记录</span></button>
          <button className={activeView === "assistant" ? "is-current" : ""} onClick={() => changeView("assistant")}><ChatBubbleIcon /><span>助手</span></button>
          <button className={activeView === "relax" ? "is-current" : ""} onClick={() => changeView("relax")}><MagicWandIcon /><span>疗愈</span></button>
        </nav>
    </>
  );
}
