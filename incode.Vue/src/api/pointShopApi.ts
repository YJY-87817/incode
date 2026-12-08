import axios from "axios";
import type { ResultDto } from "@/types/api";
import type {
  Order,
  OrderDetail,
  OrderRequest,
  Product,
  ShipAddress,
  Shipped,
  ShippedRequest,
} from "@/types/pointShop";

// 使用全域 axios（main.js 設定 baseURL / withCredentials）：回傳完整的 AxiosResponse，body 在 res.data

// ===== 商品 =====
export const getProducts = () => axios.get<ResultDto<Product[]>>("/ProductApi");

export const getProductSearch = (keyword: string) =>
  axios.get<ResultDto<Product[]>>("/ProductApi/search", {
    params: { keyword },
  });

// ===== 訂單 (需登入) =====
export const getOrdersByUser = () =>
  axios.get<ResultDto<Order[]>>("/OrderApi/order");

export const getOrderDetails = (orderId: number) =>
  axios.get<ResultDto<OrderDetail[]>>(`/OrderApi/orderdetail/${orderId}`);

export const getShippedDetails = (orderId: number) =>
  axios.get<ResultDto<Shipped[]>>(`/OrderApi/shippeddetail/${orderId}`);

/** 建立訂單；成功時 data 為訂單編號 */
export const postCreateOrder = (newOrder: OrderRequest) =>
  axios.post<ResultDto<number>>("/OrderApi/OrderPost", newOrder);

export const putCancelOrder = (orderId: number) =>
  axios.put<ResultDto<number>>(`/OrderApi/CancelOrder/${orderId}`);

export const putShippedOrder = (
  shippedDetail: ShippedRequest,
  shippedId: number,
) => axios.put<ResultDto<number>>(`/OrderApi/ShippedPut/${shippedId}`, shippedDetail);

// 取得會員曾填寫過的寄送資料
export const getShipAddresses = () =>
  axios.get<ResultDto<ShipAddress[]>>("/OrderApi/shipaddress");
