// 客服聊天（對照 incode.MVC/ApiControllers/Chat/ChatMessagesApiController.cs、Dtos/Chat/*）
import type { IsoDateTime } from "@/types/api";

/** 後端 ChatMessageDto（GET api/ChatMessages/GetHistory/{sessionId}） */
export interface ChatHistoryMessage {
  chatMessageId: number;
  sessionId: number;
  /** user、assistant、system */
  role: string;
  body: string;
  createdAt: IsoDateTime;
  isImage: boolean;
}

/** POST api/ChatMessages/GetOrCreateSession */
export interface ChatSessionResponse {
  sessionId: number;
  isNew: boolean;
}

/** POST api/ChatMessages/SwitchMode */
export interface SwitchModeResponse {
  success: boolean;
  /** live（真人客服）或 ai */
  mode: string;
  sessionId: number;
}

/** GET api/ChatMessages/CheckLogin */
export interface ChatLoginStatus {
  isLoggedIn: boolean;
}
