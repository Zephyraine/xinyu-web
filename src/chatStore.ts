export type SupportNeed = "安放情绪" | "说出感受" | "理清困扰" | "迈出一步";

export type StoredChatMessage = {
  id: string;
  conversationId: string;
  seq: number;
  role: "assistant" | "user";
  text: string;
  createdAt: number;
  safetyLevel?: string;
  model?: string;
};

export type StoredConversation = {
  id: string;
  title: string;
  supportMode: SupportNeed;
  createdAt: number;
  updatedAt: number;
  lastPreview: string;
  summary: string;
  summaryUpToSeq: number;
};

export type ChatExport = {
  version: 1;
  exportedAt: string;
  conversations: StoredConversation[];
  messages: StoredChatMessage[];
};

const DB_NAME = "xinyu-chat";
const DB_VERSION = 1;
const SUMMARY_LIMIT = 800;

let dbPromise: Promise<IDBDatabase> | null = null;

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("conversations")) {
        const store = db.createObjectStore("conversations", { keyPath: "id" });
        store.createIndex("updatedAt", "updatedAt");
      }
      if (!db.objectStoreNames.contains("messages")) {
        const store = db.createObjectStore("messages", { keyPath: "id" });
        store.createIndex("conversationId", "conversationId");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

export async function listConversations(): Promise<StoredConversation[]> {
  const db = await openDb();
  const rows = await requestToPromise(db.transaction("conversations").objectStore("conversations").getAll());
  return (rows as StoredConversation[]).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getMessages(conversationId: string): Promise<StoredChatMessage[]> {
  const db = await openDb();
  const store = db.transaction("messages").objectStore("messages");
  const rows = await requestToPromise(store.index("conversationId").getAll(conversationId));
  return (rows as StoredChatMessage[]).sort((a, b) => a.seq - b.seq);
}

export async function createConversation(conversation: StoredConversation): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction("conversations", "readwrite");
  transaction.objectStore("conversations").put(conversation);
  await transactionDone(transaction);
}

export async function updateConversation(conversation: StoredConversation): Promise<void> {
  await createConversation(conversation);
}

export async function addMessage(message: StoredChatMessage): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction("messages", "readwrite");
  transaction.objectStore("messages").put(message);
  await transactionDone(transaction);
}

export async function deleteConversation(conversationId: string): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction(["conversations", "messages"], "readwrite");
  transaction.objectStore("conversations").delete(conversationId);
  const index = transaction.objectStore("messages").index("conversationId");
  const request = index.openCursor(conversationId);
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) return;
    cursor.delete();
    cursor.continue();
  };
  await transactionDone(transaction);
}

export async function exportAll(): Promise<ChatExport> {
  const db = await openDb();
  const [conversations, messages] = await Promise.all([
    requestToPromise(db.transaction("conversations").objectStore("conversations").getAll()),
    requestToPromise(db.transaction("messages").objectStore("messages").getAll()),
  ]);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    conversations: conversations as StoredConversation[],
    messages: messages as StoredChatMessage[],
  };
}

export async function importAll(raw: unknown): Promise<{ conversations: number; messages: number }> {
  if (!raw || typeof raw !== "object") throw new Error("文件内容不是有效的心屿对话备份。");
  const data = raw as Partial<ChatExport>;
  if (!Array.isArray(data.conversations) || !Array.isArray(data.messages)) {
    throw new Error("备份文件缺少 conversations 或 messages。");
  }
  const db = await openDb();
  const [existingConversationKeys, existingMessageKeys] = await Promise.all([
    requestToPromise(db.transaction("conversations").objectStore("conversations").getAllKeys()),
    requestToPromise(db.transaction("messages").objectStore("messages").getAllKeys()),
  ]);
  const conversationKeys = new Set(existingConversationKeys.map(String));
  const messageKeys = new Set(existingMessageKeys.map(String));

  const conversations = data.conversations.filter((item): item is StoredConversation => {
    if (!item || typeof item.id !== "string" || typeof item.supportMode !== "string") return false;
    return !conversationKeys.has(item.id);
  });
  const conversationIds = new Set([
    ...conversations.map((item) => item.id),
    ...Array.from(conversationKeys),
  ]);
  const messages = data.messages.filter((item): item is StoredChatMessage => {
    if (!item || typeof item.id !== "string" || typeof item.conversationId !== "string") return false;
    if (typeof item.text !== "string" || (item.role !== "user" && item.role !== "assistant")) return false;
    return !messageKeys.has(item.id) && conversationIds.has(item.conversationId);
  });

  const transaction = db.transaction(["conversations", "messages"], "readwrite");
  for (const conversation of conversations) transaction.objectStore("conversations").put(conversation);
  for (const message of messages) transaction.objectStore("messages").put(message);
  await transactionDone(transaction);
  return { conversations: conversations.length, messages: messages.length };
}

export function buildRollingSummary(previous: string, oldMessages: StoredChatMessage[]): string {
  const userLines = oldMessages
    .filter((message) => message.role === "user")
    .map((message) => message.text.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((text) => text.slice(0, 70));
  const lastAssistant = [...oldMessages].reverse().find((message) => message.role === "assistant");
  const assistantLine = lastAssistant?.text.replace(/\s+/g, " ").trim().slice(0, 70);
  const pieces = previous ? previous.split("；").filter(Boolean).slice(-5) : [];
  for (const line of userLines.slice(-6)) pieces.push(`用户提过：${line}`);
  if (assistantLine) pieces.push(`小屿回应过：${assistantLine}`);
  return pieces.join("；").slice(-SUMMARY_LIMIT);
}

export function buildApiMessages(messages: StoredChatMessage[], summary: string): Array<{ role: "user" | "assistant"; content: string }> {
  const limit = summary ? 11 : 12;
  const recent = messages.slice(-limit).map((message) => ({
    role: message.role,
    content: message.text.slice(0, 600),
  }));
  if (!summary) return recent;
  return [
    { role: "assistant" as const, content: `（前情摘要：${summary.slice(0, 700)}）` },
    ...recent,
  ];
}
