// 點數商城（對照 incode.MVC/Dtos/PointShop/*）
import type { IsoDateTime } from "@/types/api";

/** 後端 ProductDTO */
export interface Product {
  productId: number;
  name: string;
  description: string | null;
  /** 商品圖片檔名（以 utils/pointShopUtils.ts 的 productImageUrl() 組成網址） */
  imageName: string | null;
  type: string | null;
  series: string | null;
  isPhysical: boolean;
  point: number;
  stock: number;
}

/** 後端 OrderDTO */
export interface Order {
  orderId: number;
  userId: number;
  totalPoint: number;
  remark: string | null;
  orderDate: IsoDateTime;
  /** 待處理、已出貨、已完成、已取消、其他（utils/pointShopUtils.ts 的 ORDER_STATUS） */
  status: string;
}

/** 後端 OrderDetailDTO */
export interface OrderDetail {
  orderdetailId: number;
  orderId: number;
  productId: number;
  productName: string;
  imageName: string | null;
  quantity: number;
  unitPointAtPurchase: number;
  requiresShipping: boolean;
}

/** 後端 ShippedDTO（收件資料已遮罩） */
export interface Shipped {
  shippedDetailId: number;
  shippedDate: IsoDateTime | null;
  arrivalDate: IsoDateTime | null;
  isFailed: boolean;
  remark: string | null;
  isCompleted: boolean;
  orderId: number;
  maskedName: string;
  maskedPhone: string;
  maskedAddress: string;
}

/** 後端 ShipAddressDTO：會員曾填寫過的寄送資料 */
export interface ShipAddress {
  recipientName: string;
  recipientAddress: string;
  recipientPhone: string;
}

/** 後端 NewShippedRequest（收件人姓名 / 地址 / 電話各 50 字、備註 300 字） */
export interface ShippedRequest {
  orderId?: number;
  recipientName: string;
  recipientAddress: string;
  recipientPhone: string;
  remark?: string | null;
}

/** 後端 OrderItemRequest（數量 1～1000） */
export interface OrderItemRequest {
  productId: number;
  quantity: number;
}

/** POST OrderApi/OrderPost 的內容（後端 OrderRequest；UserId 由後端以登入者設定，總點數由後端計算） */
export interface OrderRequest {
  remark?: string | null;
  items: OrderItemRequest[];
  /** 建立訂單時必填 */
  recipient: ShippedRequest;
}

/** 商品列表的篩選條件（ProductView → FilterPanel） */
export interface ProductFilters {
  minPrice: number;
  maxPrice: number;
  categories: string[];
  series: string[];
  inStock: boolean;
  search: string;
}

/** 篩選面板的類別 / 系列選項（由商品資料產生） */
export interface FilterOption {
  id: number;
  name: string;
}
