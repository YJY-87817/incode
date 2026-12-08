// 點數 / 任務（對照 incode.MVC/Dtos/Point/*）
import type { IsoDateTime } from "@/types/api";

/** 後端 PointLogDTO（GET api/PointLogApi/user/my-logs） */
export interface PointLogDto {
  pointLogId: number;
  userId: number;
  sourceType: string;
  sourceId: number | null;
  displaySource: string | null;
  displaySourceSubTitle: string | null;
  pointTypeDefinitionId: number;
  changeAmount: number;
  balanceAfter: number;
  status: string;
  createdAt: IsoDateTime | null;
  displayName: string;
}

/** 後端 MissionDTO（GET api/MissionApi） */
export interface MissionDto {
  missionId: number | null;
  missionName: string;
  missionDetail: string;
  targetType: string;
  targetCount: number;
  rewardPoints: number;
  rewardExp: number;
  category: string;
  difficulty: string;
  estimatedDuration: string;
  resetType: string;
  participantCount: number | null;
  isFeatured: boolean | null;
  lastResetAt: IsoDateTime | null;
  isActive: boolean;
  createdAt: IsoDateTime | null;
  updatedAt: IsoDateTime | null;
}

/** 後端 UserMissionViewDTO（GET api/MissionProgressApi/my-missions） */
export interface UserMissionView {
  missionProgressId: number;
  missionId: number;
  missionName: string;
  missionDetail: string;
  targetType: string;
  targetCount: number;
  rewardPoints: number;
  rewardExp: number;
  category: string;
  difficulty: string;
  estimatedDuration: string;
  resetType: string;
  isFeatured: boolean;
  isActive: boolean;
  currentCount: number;
  /** ongoing、completed、rewarded 等 */
  status: string;
  acceptedAt: IsoDateTime | null;
  completedAt: IsoDateTime | null;
  rewardedAt: IsoDateTime | null;
  progressPercentage: number;
  canClaimReward: boolean;
  displayStatus: string;
}

/** 後端 EntrustMissionDTO（GET api/EntrustMissionApi、my-entrusts） */
export interface EntrustMissionDto {
  entrustMissionId: number;
  userId: number;
  contentId: number;
  title: string;
  detail: string;
  rewardPoints: number;
  category: string;
  deadline: IsoDateTime | null;
  /** open、completed、cancelled、expired */
  status: string;
  isUrgent: boolean;
  isActive: boolean;
  createdAt: IsoDateTime | null;
  updatedAt: IsoDateTime | null;
  bestContentId: number | null;
  bestUserId: number | null;
  selectedAt: IsoDateTime | null;
  hasBestAnswer: boolean;
  isOwner: boolean;
  isBestAnswerWinner: boolean;
  username: string | null;
  imageUrl: string | null;
  bestUsername: string | null;
  bestContentPreview: string | null;
  rootContentTitle: string | null;
  replyCount: number | null;
}

/** POST api/MissionApi/{id}/claim 成功時的 data */
export interface ClaimMissionData {
  missionId: number;
  status: string;
}

/** 後端 RechargeOrderStatusDto（GET api/PointRechargeApi/order/{orderNo}） */
export interface RechargeOrderStatus {
  orderNo: string;
  /** pending（尚未收到綠界通知）、success（已加點）、failed（付款失敗 / 取消） */
  status: string | null;
  cashAmount: number;
  pointsGranted: number;
  createdAt: IsoDateTime | null;
}

/**
 * POST api/PointRechargeApi/recharge 的回應：送往綠界的表單欄位
 * （後端 Dictionary，鍵名維持綠界規定的大小寫）
 */
export type EcpayFormFields = Record<string, string> & { MerchantTradeNo: string };
