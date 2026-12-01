export interface Plan {
  id: number;
  slug: string;
  name: string;
  price_monthly: number;
  currency: string;
  max_branches: number;
  max_staff: number;
  max_products: number;
  features?: Record<string, boolean>;
}

export interface Subscription {
  id: number;
  plan_id: number;
  status: 'trial' | 'active' | 'past_due' | 'suspended';
  starts_at: string | null;
  ends_at: string | null;
  plan?: Plan;
}

export interface FeatureFlags {
  batch_expiry?: boolean;
  serial_warranty?: boolean;
  service_jobs?: boolean;
  rental_bookings?: boolean;
  variants_specs?: boolean;
  shift_register?: boolean;
  hold_bills?: boolean;
  returns?: boolean;
}

export interface IndustryPreset {
  label: string;
  units: string[];
  flags: FeatureFlags;
}

export interface Business {
  id: number;
  uuid: string;
  name: string;
  slug: string;
  business_type: string;
  phone: string | null;
  address: string | null;
  currency_symbol: string;
  currency_code: string;
  tax_rate: number;
  paper_size: '58mm' | '80mm' | 'A4';
  logo_path: string | null;
  qr_title: string | null;
  qr_image_path: string | null;
  thank_you_note: string | null;
  default_sales_person: string | null;
  feature_flags?: FeatureFlags | null;
  allow_negative_stock: boolean;
  is_active: boolean;
  active_subscription?: Subscription | null;
}

export interface Branch {
  id: number;
  uuid: string;
  business_id: number;
  name: string;
  code: string | null;
  phone: string | null;
  address: string | null;
  is_default: boolean;
  is_active: boolean;
}

export interface AuthUser {
  id: number;
  uuid: string;
  name: string;
  email: string;
  phone: string | null;
  role: 'owner' | 'manager' | 'cashier';
  is_super_admin: boolean;
  permissions: string[];
  all_permissions: string[];
  business_id: number | null;
  branch_id: number | null;
  business: Business | null;
  branches: Branch[];
}

export interface ProductCategory {
  id: number;
  name: string;
  is_active: boolean;
  products_count?: number;
}

export interface Product {
  id: number;
  uuid: string;
  branch_id: number;
  category_id: number | null;
  category?: { id: number; name: string } | null;
  item_type: 'product' | 'service';
  name: string;
  brand: string | null;
  variant_spec: string | null;
  rack_location: string | null;
  sku: string | null;
  barcode: string | null;
  batch_no: string | null;
  purchase_price?: number;
  sale_price: number;
  wholesale_price: number;
  default_discount_percent: number;
  unit: string;
  stock_qty: number;
  low_stock_alert: number;
  expiry_date: string | null;
  warranty_months: number;
  track_serial: boolean;
  is_rental: boolean;
  image_path: string | null;
  is_active: boolean;
}

export interface SaleItem {
  id?: number;
  product_id: number | null;
  product_name: string;
  barcode?: string | null;
  serial_number?: string | null;
  warranty_months?: number;
  batch_no?: string | null;
  unit: string;
  qty: number;
  returned_qty?: number;
  unit_cost?: number;
  unit_price: number;
  discount_percent: number;
  line_total: number;
  line_profit?: number;
}

export interface Sale {
  id: number;
  uuid: string;
  doc_type: 'sale' | 'estimate' | 'booking';
  price_mode: 'retail' | 'wholesale';
  bill_no: string;
  customer_id: number | null;
  customer_name: string;
  customer_phone: string | null;
  sales_person: string | null;
  vehicle_no: string | null;
  assigned_staff: string | null;
  job_status: 'pending' | 'in_progress' | 'ready' | 'completed' | null;
  total_items: number;
  total_units: number;
  subtotal: number;
  overall_discount: number;
  tax_amount: number;
  grand_total: number;
  amount_received: number;
  change_given: number;
  pending_amount: number;
  total_profit?: number;
  payment_method: string;
  payment_status: 'paid' | 'partial' | 'pending';
  sale_date: string;
  rental_start_date: string | null;
  rental_end_date: string | null;
  book_days: number | null;
  rental_id_number: string | null;
  security_deposit: number;
  rental_status: 'booked' | 'active' | 'returned' | null;
  returned_at: string | null;
  note: string | null;
  created_at: string;
  items?: SaleItem[];
}

export interface CashShift {
  id: number;
  uuid: string;
  status: 'open' | 'closed';
  opening_cash: number;
  cash_sales: number;
  cash_refunds: number;
  cash_expenses: number;
  expected_cash: number;
  actual_cash: number | null;
  variance: number | null;
  opened_at: string;
  closed_at: string | null;
  note: string | null;
  user?: { id: number; name: string } | null;
}

export interface SaleReturn {
  id: number;
  return_no: string;
  sale_id: number;
  sale?: { id: number; bill_no: string } | null;
  customer?: { id: number; name: string } | null;
  total_refund: number;
  refund_method: 'cash' | 'bank_transfer' | 'khata_adjustment';
  reason: string | null;
  return_date: string;
  items?: Array<{ id: number; product_name: string; qty: number; unit_price: number; line_refund: number }>;
}

export interface PurchaseItem {
  id?: number;
  product_id: number | null;
  product_name: string;
  barcode?: string | null;
  unit: string;
  qty: number;
  unit_cost: number;
  discount_percent: number;
  line_total: number;
}

export interface Purchase {
  id: number;
  uuid: string;
  doc_type: 'purchase' | 'estimate';
  bill_no: string;
  supplier_id: number | null;
  supplier_name: string;
  supplier_phone: string | null;
  total_items: number;
  total_units: number;
  subtotal: number;
  overall_discount: number;
  grand_total: number;
  amount_paid: number;
  pending_amount: number;
  payment_method: string;
  payment_status: 'paid' | 'partial' | 'pending';
  purchase_date: string;
  note: string | null;
  created_at: string;
  items?: PurchaseItem[];
}

export interface Party {
  id: number;
  name: string;
  phone: string | null;
  address: string | null;
  opening_balance: number;
  total_due: number;
  total_paid: number;
  balance: number;
}

export interface PartyTransaction {
  id: number;
  type: string;
  amount: number;
  payment_method: string | null;
  note: string | null;
  attachment_path: string | null;
  transaction_date: string;
}

export interface ExpenseCategory {
  id: number;
  name: string;
  is_active: boolean;
}

export interface Expense {
  id: number;
  expense_category_id: number | null;
  category?: { id: number; name: string } | null;
  title: string;
  amount: number;
  expense_date: string;
  note: string | null;
}

export interface ManualProfit {
  id: number;
  title: string;
  amount: number;
  profit_date: string;
  note: string | null;
}

export interface StaffMember {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: 'owner' | 'manager' | 'cashier';
  branch_id: number | null;
  branch?: { id: number; name: string } | null;
  permissions: string[];
  is_active: boolean;
}
