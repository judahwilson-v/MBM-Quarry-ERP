import { toPaise, fromPaise, roundMoney } from "@/lib/domain/money";

export type DiscountType = "percentage" | "fixed";

export type SalesMasterVehicle = {
  id: string;
  vehicleNumber: string;
  partyId?: string | null;
  partyName?: string | null;
  companyBodyQty?: number | null;
  extraBodyQty?: number | null;
};

export type SalesMasterMaterial = {
  id: string;
  materialName: string;
  ratePerCft: number;
};

export type SalesDraft = {
  id?: string;
  saleDate?: string;
  vehicleNumber: string;
  partyName: string;
  partyId?: string | null;
  materialId: string;
  ratePerCft?: string | number | null;
  qty: string | number;
  discountType: DiscountType;
  discountValue: string | number;
  cashPaid?: string | number | null;
  bankPaid?: string | number | null;
  gPayPaid?: string | number | null;
  remarks?: string | null;
  bookNumber?: string | null;
  pageNumber?: string | null;
  quantityReason?: string | null;
  gstEnabled?: boolean;
};

export type SalesEngineResult = {
  saleDate: Date;
  vehicleNumber: string;
  partyName: string;
  partyId?: string | null;
  materialId: string;
  materialName: string;
  ratePerCft: number;
  qty: number;
  originalQty: number;
  qtyChanged: boolean;
  quantityReason: string | null;
  tripDelta: number;
  discountType: DiscountType;
  discountValue: number;
  amount: number;
  discountAmount: number;
  finalAmount: number;
  cashPaid: number;
  bankPaid: number;
  gPayPaid: number;
  paidTotal: number;
  remainingCredit: number;
  gstEnabled: boolean;
  gstRate: number;
  sgst: number;
  cgst: number;
  gstAmount: number;
  remarks: string | null;
};

export type SalesEngineDeps = {
  vehicle?: SalesMasterVehicle | null;
  material?: SalesMasterMaterial | null;
};

function normalizeVehicleNumber(value: string) {
  return value.trim().replace(/\s+/g, " ").toUpperCase();
}

function cleanText(value?: string | null) {
  const text = value?.trim() ?? "";
  return text || null;
}

function parseNumber(value: string | number | null | undefined, label: string, required = true) {
  if (value === null || value === undefined || value === "") {
    if (required) throw new Error(`${label} is required.`);
    return null;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`${label} must be a valid number.`);
  return number;
}

function parseDateInput(value?: string | null) {
  if (!value) return new Date();
  const text = value.trim();
  // Exactly two accepted input shapes, no input expansion over baseline:
  // - A date-only label ("2026-11-10") is a business date chosen by the user:
  //   canonical local-midnight write, unchanged.
  // - A timezone-qualified serialized datetime ("2026-11-09T18:30:00.000Z",
  //   offset forms included) is an exact instant - typically a stored Date
  //   resent by an inline editor that did not change the date - preserved
  //   as-is on any host, never reduced to a host-local day.
  // Timezone-less datetimes, partial strings and bare numbers keep the
  // baseline rejection: no new date policy.
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const date = new Date(`${text}T00:00:00`);
    if (Number.isNaN(date.getTime())) throw new Error("Date is invalid.");
    return date;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:?\d{2})$/.test(text)) {
    const instant = new Date(text);
    if (Number.isNaN(instant.getTime())) throw new Error("Date is invalid.");
    return instant;
  }
  throw new Error("Date is invalid.");
}
export function deriveSalesEngine(draft: SalesDraft, deps: SalesEngineDeps) {
  const vehicleNumber = normalizeVehicleNumber(cleanText(draft.vehicleNumber) ?? "");
  const partyName = cleanText(draft.partyName) ?? "";
  const material = deps.material;
  if (!material) throw new Error("Material is required.");

  const qtyInput = parseNumber(draft.qty, "Qty") ?? 0;
  const rateInput =
    draft.ratePerCft !== undefined && draft.ratePerCft !== null && draft.ratePerCft !== ""
      ? parseNumber(draft.ratePerCft, "Rate")
      : null;

  const companyQty = deps.vehicle?.companyBodyQty ?? null;
  const extraQty = deps.vehicle?.extraBodyQty ?? null;
  
  const originalQty = qtyInput;
  const qty = qtyInput;
  
  const isCompanyQty = companyQty !== null && companyQty > 0 && roundMoney(companyQty) === roundMoney(qty);
  const isExtraQty = extraQty !== null && extraQty > 0 && roundMoney(extraQty) === roundMoney(qty);
  const hasDefaultQty = (companyQty !== null && companyQty > 0) || (extraQty !== null && extraQty > 0);
  
  const qtyChanged = hasDefaultQty && !isCompanyQty && !isExtraQty;
  const quantityReason = qtyChanged ? cleanText(draft.quantityReason) : null;

  if (qty <= 0) throw new Error("Qty must be greater than 0.");
  if (qtyChanged && !quantityReason) throw new Error("Quantity reason is required when quantity differs from vehicle defaults.");

  const ratePerCft = rateInput !== null ? rateInput : material.ratePerCft;
  if (ratePerCft < 0) throw new Error("Rate must be zero or greater.");
  const rateChanged = rateInput !== null && roundMoney(rateInput) !== roundMoney(material.ratePerCft);
  if (rateChanged && !cleanText(draft.remarks)) {
    throw new Error("Remarks are required when the rate differs from the material's default rate.");
  }

  const cashPaid = parseNumber(draft.cashPaid, "Cash Paid", false) ?? 0;
  const bankPaid = parseNumber(draft.bankPaid, "Bank Paid", false) ?? 0;
  const gPayPaid = parseNumber(draft.gPayPaid, "GPay Paid", false) ?? 0;
  const discountValue = parseNumber(draft.discountValue, "Discount", false) ?? 0;

  if (cashPaid < 0) throw new Error("Cash Paid cannot be negative.");
  if (bankPaid < 0) throw new Error("Bank Paid cannot be negative.");
  if (gPayPaid < 0) throw new Error("GPay Paid cannot be negative.");
  if (discountValue < 0) throw new Error("Discount cannot be negative.");
  if (!["percentage", "fixed"].includes(draft.discountType)) throw new Error("Discount type is invalid.");

  const amountPaise = toPaise(qty * ratePerCft);
  const amount = fromPaise(amountPaise);
  const discountAmountPaise =
    draft.discountType === "percentage"
      ? toPaise((amount * discountValue) / 100)
      : toPaise(discountValue);
  const discountAmount = fromPaise(discountAmountPaise);
  if (discountAmountPaise > amountPaise) throw new Error("Discount cannot be greater than amount.");
  if (discountAmountPaise > 0 && !cleanText(draft.remarks)) {
    throw new Error("Remarks are required when a discount is applied.");
  }

  const subtotalPaise = amountPaise - discountAmountPaise;
  const subtotal = fromPaise(subtotalPaise);

  const gstEnabled = draft.gstEnabled ?? false;
  // R5-04: Provisional 5% intra-state split (2.5% CGST + 2.5% SGST) pending
  // accountant confirmation before production launch.
  const gstRate = 5;
  let sgst = 0;
  let cgst = 0;
  let gstAmount = 0;
  let gstAmountPaise = 0;

  if (gstEnabled) {
    gstAmountPaise = toPaise((subtotal * gstRate) / 100);
    const sgstPaise = Math.round(gstAmountPaise / 2);
    const cgstPaise = gstAmountPaise - sgstPaise;
    gstAmount = fromPaise(gstAmountPaise);
    sgst = fromPaise(sgstPaise);
    cgst = fromPaise(cgstPaise);
  }

  const finalAmountPaise = subtotalPaise + gstAmountPaise;
  const finalAmount = fromPaise(finalAmountPaise);
  const paidTotalPaise = toPaise(cashPaid) + toPaise(bankPaid) + toPaise(gPayPaid);
  const paidTotal = fromPaise(paidTotalPaise);
  if (paidTotalPaise > finalAmountPaise && !(draft as any).allowCorrectionOverpayment) {
    throw new Error("Payment cannot exceed final amount.");
  }
  const remainingCredit = paidTotalPaise >= finalAmountPaise
    ? 0
    : fromPaise(finalAmountPaise - paidTotalPaise);

  return {
    saleDate: parseDateInput(draft.saleDate),
    vehicleNumber,
    partyName,
    partyId: (draft as any).partyId ?? deps.vehicle?.partyId ?? null,
    materialId: material.id,
    materialName: material.materialName,
    ratePerCft,
    qty: roundMoney(qty),
    originalQty: roundMoney(originalQty),
    qtyChanged,
    quantityReason,
    tripDelta: 1,
    discountType: draft.discountType,
    discountValue,
    amount,
    discountAmount,
    finalAmount,
    gstEnabled,
    gstRate,
    sgst,
    cgst,
    gstAmount,
    cashPaid,
    bankPaid,
    gPayPaid,
    paidTotal,
    remainingCredit,
    remarks: cleanText(draft.remarks),
  } satisfies SalesEngineResult;
}
