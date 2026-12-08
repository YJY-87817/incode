import { defineStore } from "pinia";
import { ref } from "vue";

/** 聊天訊息（ChatWidget.vue 顯示用） */
export interface ChatMessage {
  /** user：會員；ai：AI、真人客服與系統訊息 */
  role: "user" | "ai";
  /** 會員的訊息是純文字；其他是 HTML（顯示前經 toSafeHtml） */
  text?: string;
  time?: Date | string;
  imageUrl?: string | null;
  /** 真人客服的訊息 */
  isHuman?: boolean;
  /** 系統提示（轉接、錯誤訊息） */
  isSystem?: boolean;
}

const SESSION_STORAGE_KEY = "chatSessionId";

export const useChatStore = defineStore("chat", () => {
  // ================= State =================
  const sessionId = ref(0);
  const connectionId = ref("");
  const loading = ref(false);
  const messages = ref<ChatMessage[]>([]);

  // ================= Actions =================

  // 新增訊息，例如 { role: 'user', text: '你好', time: Date, imageUrl: ... }
  const addMessage = (message: ChatMessage): void => {
    messages.value.push(message);
  };

  const clearMessages = (): void => {
    messages.value = [];
  };

  // 設定 SignalR Connection ID
  const setConnectionId = (id: string): void => {
    connectionId.value = id;
  };

  // 設定 Session ID，並同步到 localStorage（重新整理後 ChatWidget 讀取）
  const setSessionId = (id: number): void => {
    sessionId.value = id;
    if (id) {
      localStorage.setItem(SESSION_STORAGE_KEY, String(id));
    }
  };

  // 重置對話 (登出或清除時用)
  const resetSession = (): void => {
    sessionId.value = 0;
    messages.value = [];
    localStorage.removeItem(SESSION_STORAGE_KEY);
  };

  return {
    messages,
    sessionId,
    connectionId,
    loading,

    addMessage,
    clearMessages,
    setConnectionId,
    setSessionId,
    resetSession,
  };
});
