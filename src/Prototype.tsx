import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  Cross2Icon,
  HomeIcon,
  ImageIcon,
  MagnifyingGlassIcon,
  Pencil1Icon,
  PersonIcon,
  PlusIcon,
  SpeakerLoudIcon,
  StarIcon,
} from "@radix-ui/react-icons";
import { BottomSheet, Carousel, MobileScroll } from "./mobile";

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
  { id: "tired", label: "疲惫", sprite: "base", spriteIndex: 3 },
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
};

const STORAGE_KEY = "xinyu-notes-v2";

function loadNotes(): Note[] {
  try {
    const current = window.localStorage.getItem(STORAGE_KEY);
    if (current) return JSON.parse(current) as Note[];
    const legacy = window.localStorage.getItem("xinyu-notes-v1");
    return legacy ? (JSON.parse(legacy) as Note[]) : [];
  } catch {
    return [];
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

function MoodCloud({ source, index, compact = false }: { source: "base" | "extra"; index: number; compact?: boolean }) {
  const src = source === "base" ? assetUrl("moods/watercolor-cloud-moods.webp") : assetUrl("moods/watercolor-cloud-moods-extra.webp");
  return (
    <span className={`cloud-icon is-${source} ${compact ? "is-compact" : ""}`} aria-hidden="true">
      <img src={src} alt="" loading="lazy" decoding="async" style={{ left: `${index * -100}%` }} />
    </span>
  );
}

function buildDemoFeedback(item: Note) {
  const islandName = islands[item.island].name;
  const moodLabel = moods.find((entry) => entry.id === item.mood)?.label ?? "此刻";
  if (["tired", "anxious", "fearful", "angry"].includes(item.mood)) {
    return `我留意到你把这件事放在「${islandName}」岛，并将此刻描述为${moodLabel}。先不用急着解决全部问题，可以尝试写下今天最小、最可控的一步。`;
  }
  if (["bright", "warm", "excited"].includes(item.mood)) {
    return `这段记录里有一种${moodLabel}的力量。它已经被安放在「${islandName}」岛，之后回看时，也许能提醒你什么正在让生活变得更有光。`;
  }
  return `你为「${islandName}」岛留下了一段平静的观察。可以继续留意这件事接下来带来的变化，不必马上给它下结论。`;
}

export default function Prototype() {
  const [active, setActive] = useState(0);
  const [composerOpen, setComposerOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [note, setNote] = useState("");
  const [mood, setMood] = useState<MoodId>("calm");
  const [tags, setTags] = useState<string[]>([]);
  const [customTag, setCustomTag] = useState("");
  const [images, setImages] = useState<Attachment[]>([]);
  const [audio, setAudio] = useState<Attachment | undefined>();
  const [notes, setNotes] = useState<Note[]>(loadNotes);
  const [query, setQuery] = useState("");
  const [attachmentError, setAttachmentError] = useState("");
  const [storageError, setStorageError] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [flightMood, setFlightMood] = useState<MoodId | null>(null);
  const [agentThinking, setAgentThinking] = useState(false);
  const [agentMessage, setAgentMessage] = useState("");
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

  const activeNotes = useMemo(() => notes.filter((item) => item.island === active), [notes, active]);
  const latestNote = activeNotes[0];
  const latestFeedback = agentMessage || latestNote?.feedback;
  const filteredNotes = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return notes;
    return notes.filter((item) => {
      const searchable = [item.text, islands[item.island].name, ...(item.tags ?? [])].join(" ").toLowerCase();
      return searchable.includes(needle);
    });
  }, [notes, query]);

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
    const oversized = selected.find((file) => file.size > 1.5 * 1024 * 1024);
    if (oversized) {
      setAttachmentError("单张图片请控制在 1.5MB 以内，最多上传 3 张。 ");
      return;
    }
    const next = await Promise.all(selected.map(async (file) => ({ name: file.name, type: file.type, dataUrl: await fileToDataUrl(file) })));
    setImages((current) => [...current, ...next].slice(0, 3));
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

  const saveNote = () => {
    if (!note.trim() && !images.length && !audio) return;
    const id = crypto.randomUUID();
    const nextNote: Note = { id, island: active, text: note.trim(), mood, createdAt: new Date().toISOString(), tags, images, audio };
    setNotes((current) => [nextNote, ...current]);
    setComposerOpen(false);
    setFlightMood(mood);
    setAgentThinking(true);
    setAgentMessage("");
    window.setTimeout(() => setFlightMood(null), 3000);
    window.setTimeout(() => {
      const feedback = buildDemoFeedback(nextNote);
      setNotes((current) => current.map((item) => item.id === id ? { ...item, feedback } : item));
      setAgentMessage(feedback);
      setAgentThinking(false);
    }, 1700);
    resetComposer();
  };

  const deleteNote = (id: string) => setNotes((current) => current.filter((item) => item.id !== id));
  const flightCloud = flightMood ? moods.find((item) => item.id === flightMood) : undefined;

  return (
    <MobileScroll className="app-screen">
      <main className="xinyu-shell" aria-label="心屿首页">
        <header className="topbar">
          <button className="brand-mark" aria-label="回到第一座岛" onClick={() => goTo(0)}>心屿</button>
          <button className="daylight" onClick={() => setTimelineOpen(true)}><ClockIcon /> 时光记录</button>
          <button className="profile-orbit" aria-label="个人概览" onClick={() => setProfileOpen(true)}><PersonIcon /></button>
        </header>

        <section className="hero-copy" aria-live="polite"><p>{islands[active].eyebrow}</p><h1>{islands[active].name}</h1><div className="title-rule" /></section>

        <Carousel className="island-carousel" contentClassName="island-track" ariaLabel="六座心屿，横向滑动切换">
          {islands.map((island, index) => (
            <article className="island-slide is-ready" data-index={index} key={island.name} ref={(node) => { slideRefs.current[index] = node; }} aria-label={`${island.name}岛`}>
              <div className="island-art-wrap"><img src={island.image} alt={`${island.name}水彩悬浮岛，主要场景为${island.landmark}`} loading={index === 0 ? "eager" : "lazy"} decoding="async" fetchPriority={index === 0 ? "high" : "low"} /></div>
              <div className="landmark-caption"><span>{String(index + 1).padStart(2, "0")}</span><p>{island.landmark}</p></div>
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

        <section className={`agent-response ${agentThinking ? "is-thinking" : ""}`}>
          <header><span><StarIcon /> 心屿回应</span><small>智能体接入预览</small></header>
          {agentThinking ? <p className="thinking-copy"><i /><i /><i />正在理解这段记录</p> : <p>{latestFeedback ?? "保存一段记录后，未来的智能体会在这里给出温和、具体的文字回应。"}</p>}
          <footer>正式版本将由智能体结合本次事件、情绪与历史记录生成反馈。</footer>
        </section>

        <nav className="bottom-nav" aria-label="主要功能">
          <button className="is-current" onClick={() => goTo(active)}><HomeIcon />岛屿</button>
          <button onClick={() => setTimelineOpen(true)}><ClockIcon />时间线</button>
          <button onClick={() => setProfileOpen(true)}><PersonIcon />我的</button>
        </nav>

        {flightCloud ? <div className="success-flight" role="status" aria-label="记录保存成功"><MoodCloud source={flightCloud.sprite} index={flightCloud.spriteIndex} /></div> : null}
      </main>

      <BottomSheet open={composerOpen} onOpenChange={setComposerOpen} title="留在这座岛上" description={`记录会保存在「${islands[active].name}」岛和当前浏览器中。`} snap={0.88}>
        <div className="composer-body rich-composer">
          <section><label htmlFor="island-note">这一刻，你想记住什么？</label><div className="note-field"><Pencil1Icon /><textarea id="island-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="今天发生了什么？" maxLength={500} autoFocus /></div><div className="composer-meta"><span>{note.length}/500</span><span>内容仅保存在本机</span></div></section>

          <section><label>此刻的感受</label><Carousel className="mood-picker" contentClassName="mood-picker-track" ariaLabel="选择此刻的感受，左右滑动查看更多">{moods.map((item) => <button key={item.id} className={mood === item.id ? "is-selected" : ""} onClick={() => setMood(item.id)}><MoodCloud source={item.sprite} index={item.spriteIndex} /><small>{item.label}</small></button>)}</Carousel></section>

          <section><label>添加图片或语音</label><div className="attachment-actions"><button onClick={() => imageInputRef.current?.click()}><ImageIcon />图片 <small>{images.length}/3</small></button><button onClick={() => audioInputRef.current?.click()}><SpeakerLoudIcon />上传语音</button><button className={recording ? "is-recording" : ""} onClick={recording ? stopRecording : startRecording}><span className="record-dot" />{recording ? `停止 ${recordSeconds}s` : "直接录音"}</button></div><input ref={imageInputRef} hidden type="file" accept="image/*" multiple onChange={(event) => { void addImages(event.target.files); event.target.value = ""; }} /><input ref={audioInputRef} hidden type="file" accept="audio/*" onChange={(event) => { void addAudioFile(event.target.files?.[0]); event.target.value = ""; }} />
            {images.length ? <div className="image-previews">{images.map((image, index) => <figure key={`${image.name}-${index}`}><img src={image.dataUrl} alt={image.name} /><button aria-label={`移除${image.name}`} onClick={() => setImages((current) => current.filter((_, itemIndex) => itemIndex !== index))}><Cross2Icon /></button></figure>)}</div> : null}
            {audio ? <div className="audio-preview"><SpeakerLoudIcon /><div><strong>{audio.name}</strong><audio controls src={audio.dataUrl} /></div><button aria-label="移除语音" onClick={() => setAudio(undefined)}><Cross2Icon /></button></div> : null}
          </section>

          <section><label>添加标签，方便以后查找</label><div className="tag-cloud">{suggestedTags.map((tag) => <button key={tag} className={tags.includes(tag) ? "is-selected" : ""} onClick={() => toggleTag(tag)}>#{tag}</button>)}</div><div className="custom-tag"><span>#</span><input value={customTag} onChange={(event) => setCustomTag(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addCustomTag(); } }} placeholder="自定义标签" maxLength={12} /><button onClick={addCustomTag}>添加</button></div>{tags.length ? <div className="selected-tags">{tags.map((tag) => <button key={tag} onClick={() => toggleTag(tag)}>#{tag}<Cross2Icon /></button>)}</div> : null}</section>

          {attachmentError || storageError ? <p className="form-error">{attachmentError || storageError}</p> : null}
          <button className="composer-final-save" onClick={saveNote} disabled={!note.trim() && !images.length && !audio}>
            <span>{!note.trim() && !images.length && !audio ? "写文字或添加附件后即可保存" : `保存到「${islands[active].name}」`}</span>
            <strong>保存记录</strong>
          </button>
        </div>
      </BottomSheet>

      <BottomSheet open={timelineOpen} onOpenChange={setTimelineOpen} title="时光记录" description={notes.length ? `一共留下了 ${notes.length} 个片刻。` : "这里会收集你在各座岛留下的片刻。"} snap={0.84}>
        <div className="timeline-tools"><MagnifyingGlassIcon /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索内容、岛屿或标签" />{query ? <button aria-label="清除搜索" onClick={() => setQuery("")}><Cross2Icon /></button> : null}</div>
        <div className="timeline-list">
          {filteredNotes.length ? filteredNotes.map((item) => {
            const itemMood = moods.find((entry) => entry.id === item.mood) ?? moods[1];
            return <article className="timeline-note" key={item.id}><div className="timeline-meta"><MoodCloud source={itemMood.sprite} index={itemMood.spriteIndex} compact />{islands[item.island].name}<time>{formatDate(item.createdAt)}</time></div>{item.text ? <p>{item.text}</p> : null}{item.tags?.length ? <div className="note-tags">{item.tags.map((tag) => <span key={tag}>#{tag}</span>)}</div> : null}{item.images?.length ? <div className="note-images">{item.images.map((image, index) => <img key={`${image.name}-${index}`} src={image.dataUrl} alt={image.name} />)}</div> : null}{item.audio ? <audio className="note-audio" controls src={item.audio.dataUrl} /> : null}{item.feedback ? <blockquote><StarIcon />{item.feedback}</blockquote> : null}<button onClick={() => deleteNote(item.id)}>删除</button></article>;
          }) : <div className="empty-state"><ClockIcon /><p>{query ? "没有找到相关记录" : "还没有记录"}</p><span>{query ? "换个关键词或标签试试。" : "从一件很小的事开始就好。"}</span></div>}
        </div>
      </BottomSheet>

      <BottomSheet open={profileOpen} onOpenChange={setProfileOpen} title="我的心屿" description="六座岛记录着生活不同方向的变化。" snap={0.68}><div className="profile-summary"><div className="total-memory"><strong>{notes.length}</strong><span>全部记录</span></div><div className="island-stats">{islands.map((island, index) => <button key={island.name} onClick={() => { setProfileOpen(false); goTo(index); }}><span>{island.name}</span><strong>{notes.filter((item) => item.island === index).length}</strong></button>)}</div></div></BottomSheet>
    </MobileScroll>
  );
}

