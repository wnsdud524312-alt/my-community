export type PointShopKind =
  | "text_promo"
  | "video_promo"
  | "banner_promo";

export const POINT_SHOP_PRODUCTS: Record<
  PointShopKind,
  {
    name: string;
    description: string;
    defaultPrice: number;
  }
> = {
  text_promo: {
    name: "문구 홍보 신청",
    description: "문구 형태로 홍보가 노출됩니다.",
    defaultPrice: 500,
  },
  video_promo: {
    name: "영상 홍보 신청",
    description: "유튜브 영상 링크 기반 홍보입니다.",
    defaultPrice: 1000,
  },
  banner_promo: {
    name: "배너 홍보 신청",
    description: "배너 이미지로 홍보가 노출됩니다.",
    defaultPrice: 2000,
  },
};
