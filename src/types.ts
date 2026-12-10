export interface Game {
  id: string;
  title: string;
  slug: string;
  price: number; // in RM (e.g. 15.00)
  originalPrice?: number;
  category: 'Aksi' | 'Arcade' | 'Teka-Teki' | 'Retro' | 'Kasual' | 'RPG';
  rating: number;
  reviewsCount: number;
  players: string;
  description: string;
  longDescription: string;
  features: string[];
  badge?: string;
  icon: string;
  coverImage: string;
  screenshots: string[];
  fileSize: string; // e.g. "3.2 MB"
  demoAvailable: boolean;
  demoType: 'space-defender' | 'cyber-runner' | 'memory-puzzle' | 'external-url';
  gameUrl?: string;
  demoUrl?: string;
  hasHostedHtml?: boolean;
  isCustom?: boolean;
  published?: boolean;
}

export interface CartItem {
  game: Game;
  quantity: number;
}

export type OrderStatus = 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED';

export interface Order {
  orderId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  discountCode?: string;
  totalAmount: number; // in RM
  status: OrderStatus;
  billCode?: string;
  paymentUrl?: string;
  toyyibRefNo?: string;
  transactionTime?: string;
  createdAt: string;
  licenseKeys: Record<string, string>; // gameId -> license key
  accessUrls: Record<string, string>; // gameId -> PWA launch url
}

export interface ToyyibPayCreateBillPayload {
  userSecretKey: string;
  categoryCode: string;
  billName: string;
  billDescription: string;
  billPriceSetting: number;
  billPayorInfo: number;
  billAmount: number; // in cents
  billReturnUrl: string;
  billCallbackUrl: string;
  billExternalReferenceNo: string;
  billTo: string;
  billEmail: string;
  billPhone: string;
  billSplitPayment: number;
  billSplitPaymentArgs?: string;
  billPaymentChannel?: string;
  billContentEmail?: string;
  billChargeToCustomer?: number;
}

export interface ToyyibPayCallbackData {
  refno: string;
  status: '1' | '2' | '3' | string; // 1 = success, 2 = pending, 3 = failed
  reason?: string;
  billcode: string;
  order_id: string;
  amount: string;
  transaction_time?: string;
}
