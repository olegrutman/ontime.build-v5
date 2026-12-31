// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

// An enum value in a response that this build was not generated with reaches screens as this literal.
export const UNKNOWN_ENUM_VALUE = "__unknown__";

interface EnumShape {
  enum?: unknown[];
  props?: Record<string, EnumShape>;
  items?: EnumShape;
  anyOf?: Record<string, EnumShape>;
}

function _knownEnums(value: unknown, shape: EnumShape): unknown {
  if (shape.enum) return shape.enum.includes(value) ? value : UNKNOWN_ENUM_VALUE;
  if (shape.anyOf) {
    const branch = shape.anyOf[value === null ? "null" : Array.isArray(value) ? "array" : typeof value];
    return branch ? _knownEnums(value, branch) : value;
  }
  if (Array.isArray(value)) {
    const items = shape.items;
    return items ? value.map((item) => _knownEnums(item, items)) : value;
  }
  if (value !== null && typeof value === "object" && shape.props) {
    const record = value as Record<string, unknown>;
    for (const [key, prop] of Object.entries(shape.props)) {
      if (Object.prototype.hasOwnProperty.call(record, key)) record[key] = _knownEnums(record[key], prop);
    }
  }
  return value;
}

export interface AcceptInvitationInput {
  projectId: string;
}
export interface AcceptInvitationOutput {
  projectId: string;
  projectName: string;
  address: string | null;
  invitedBy: string | null;
  role: string;
  company: string | null;
  invitedAt: string | null;
  status: string;
  canDecide: boolean;
  note: string | null;
}
/** Accepts a project invitation for the signed-in person's company, through the website's own step. */
export function acceptInvitation(input: AcceptInvitationInput): Promise<AcceptInvitationOutput> {
  const { projectId, ...rest } = input;
  return api.post<AcceptInvitationOutput>(`/api/public/invitations/${encodeURIComponent(String(projectId))}/accept`, rest);
}

export interface ActOnPurchaseOrderInput {
  id: string;
  action: "submit" | "approve" | "return" | "remind" | "ordered" | "schedule" | "delivered" | "delete";
  email?: string;
  date?: string;
}
export interface ActOnPurchaseOrderOutput {
  order: {
    id: string;
    projectId: string | null;
    projectName: string | null;
    url: string;
    number: string;
    name: string;
    status: string;
    lifecycle: string;
    stages: {
      label: string;
      state: string;
      at: string | null;
    }[];
    supplier: string | null;
    supplierRaised: boolean;
    createdAt: string;
    scheduledFor: string | null;
    deliveredAt: string | null;
    notes: string | null;
    priceHidden: boolean;
    lines: {
      id: string;
      number: number;
      sku: string | null;
      description: string;
      detail: string | null;
      note: string | null;
      quantity: number;
      unit: string;
      unitPrice: number | null;
      total: number | null;
      unavailable: boolean;
      supplierNote: string | null;
      leadDays: number | null;
      change: string | null;
    }[];
    removed: {
      id: string;
      sku: string | null;
      description: string;
      quantity: number;
      unit: string;
    }[];
    totals: {
      subtotal: number;
      taxPercent: number;
      tax: number;
      total: number;
    } | null;
    timeline: {
      label: string;
      at: string | null;
    }[];
    actions: {
      key: string;
      label: string;
      blocked: string | null;
      style: string;
      confirm: {
        title: string;
        body: string;
        label: string;
      } | null;
      needs: string | null;
    }[];
    waiting: string | null;
    pricing: {
      taxPercent: number;
    } | null;
    canEdit?: boolean;
    extras?: {
      emailTo: string | null;
      invoice: {
        label: string;
      } | null;
    };
  } | null;
  message: string;
}
/** Takes one of a purchase order's actions (send, approve, return, remind, mark ordered, schedule delivery, mark delivered, delete) by the website's rules. */
export function actOnPurchaseOrder(input: ActOnPurchaseOrderInput): Promise<ActOnPurchaseOrderOutput> {
  const { id, ...rest } = input;
  return api.post<ActOnPurchaseOrderOutput>(`/api/public/purchase-orders/${encodeURIComponent(String(id))}/action`, rest);
}

export interface AddEquipmentCostInput {
  id: string;
  vendor: string;
  description: string;
  invoiceNumber?: string;
  entryDate: string;
  rentalStart?: string;
  rentalEnd?: string;
  amount: number;
  photo?: string;
  today: string;
}
export interface AddEquipmentCostOutput {
  project: {
    id: string;
    name: string;
  };
  canAdd: boolean;
  total: number;
  summary: string;
  onRent: number;
  note: string;
  avoid: string;
  entries: {
    id: string;
    description: string;
    details: string;
    rental: string;
    onRent: boolean;
    amount: number;
    hasDocument: boolean;
  }[];
  url: string;
}
/** Logs one equipment rental cost for the caller's company, with an optional photo of the invoice. */
export function addEquipmentCost(input: AddEquipmentCostInput): Promise<AddEquipmentCostOutput> {
  const { id, ...rest } = input;
  return api.post<AddEquipmentCostOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/equipment`, rest);
}

export interface AddFieldReportItemInput {
  id: string;
  kind: string;
  description: string;
  location?: string;
  quantity?: number;
  unit?: string;
}
export interface AddFieldReportItemOutput {
  id: string;
  projectId: string;
  projectName: string;
  date: string;
  number: string;
  crew: string;
  reviewer: string;
  status: string;
  stats: {
    value: string;
    label: string;
  }[];
  draft: {
    text: string;
    kinds: {
      key: string;
      label: string;
    }[];
    hasVoiceNote: boolean;
    transcript?: string | null;
    submitBlocker: string | null;
    catalogs?: {
      id: string;
      name: string;
    }[];
  } | null;
  canReview: boolean;
  items: {
    id: string;
    kind: string;
    kindLabel: string;
    description: string;
    status: string;
    statusLabel: string;
    meta: string | null;
    location: string | null;
    quantity: number | null;
    unit: string | null;
    product: string | null;
    holdReason: string | null;
    canDecide: boolean;
    canRemove: boolean;
    orderId: string | null;
    purchaseOrderId: string | null;
    convert?: {
      kind: string;
      label: string;
    };
    materialOrder?: {
      status: string;
      supplier: string;
    };
    receipt?: {
      canConfirm: boolean;
      unit: string;
      quantity: number | null;
      at: string | null;
      suggested: number | null;
    };
    request?: {
      kind: string;
      count: number;
      lengthFt: number | null;
      packageName: string | null;
      packageSize: number | null;
      unit: string;
      note: string | null;
    };
  }[];
  lanes: {
    key: string;
    title: string;
    description: string;
    items: {
      id: string;
      kind: string;
      kindLabel: string;
      description: string;
      status: string;
      statusLabel: string;
      meta: string | null;
      location: string | null;
      quantity: number | null;
      unit: string | null;
      product: string | null;
      holdReason: string | null;
      canDecide: boolean;
      canRemove: boolean;
      orderId: string | null;
      purchaseOrderId: string | null;
      convert?: {
        kind: string;
        label: string;
      };
      materialOrder?: {
        status: string;
        supplier: string;
      };
      receipt?: {
        canConfirm: boolean;
        unit: string;
        quantity: number | null;
        at: string | null;
        suggested: number | null;
      };
      request?: {
        kind: string;
        count: number;
        lengthFt: number | null;
        packageName: string | null;
        packageSize: number | null;
        unit: string;
        note: string | null;
      };
    }[];
  }[];
  source: {
    text: string | null;
    transcript: string | null;
    hasVoiceNote: boolean;
  } | null;
  photos: {
    id: string;
    url: string;
    caption: string | null;
    canRemove?: boolean;
  }[];
  summary: {
    released: number;
    total: number;
    note: string;
  };
  url: string;
}
/** Adds one hand-written update (progress, extra work, blocking problem or hours) to the reporting company's own draft. */
export function addFieldReportItem(input: AddFieldReportItemInput): Promise<AddFieldReportItemOutput> {
  const { id, ...rest } = input;
  return api.post<AddFieldReportItemOutput>(`/api/public/field-reports/${encodeURIComponent(String(id))}/items`, rest);
}

export interface AddFieldReportMaterialInput {
  id: string;
  supplierId: string;
  catalogItemId: string;
  byPackage?: boolean;
  count: number;
  lengthFt?: number;
  note?: string;
  location?: string;
  replaceItemId?: string;
}
export interface AddFieldReportMaterialOutput {
  id: string;
  projectId: string;
  projectName: string;
  date: string;
  number: string;
  crew: string;
  reviewer: string;
  status: string;
  stats: {
    value: string;
    label: string;
  }[];
  draft: {
    text: string;
    kinds: {
      key: string;
      label: string;
    }[];
    hasVoiceNote: boolean;
    transcript?: string | null;
    submitBlocker: string | null;
    catalogs?: {
      id: string;
      name: string;
    }[];
  } | null;
  canReview: boolean;
  items: {
    id: string;
    kind: string;
    kindLabel: string;
    description: string;
    status: string;
    statusLabel: string;
    meta: string | null;
    location: string | null;
    quantity: number | null;
    unit: string | null;
    product: string | null;
    holdReason: string | null;
    canDecide: boolean;
    canRemove: boolean;
    orderId: string | null;
    purchaseOrderId: string | null;
    convert?: {
      kind: string;
      label: string;
    };
    materialOrder?: {
      status: string;
      supplier: string;
    };
    receipt?: {
      canConfirm: boolean;
      unit: string;
      quantity: number | null;
      at: string | null;
      suggested: number | null;
    };
    request?: {
      kind: string;
      count: number;
      lengthFt: number | null;
      packageName: string | null;
      packageSize: number | null;
      unit: string;
      note: string | null;
    };
  }[];
  lanes: {
    key: string;
    title: string;
    description: string;
    items: {
      id: string;
      kind: string;
      kindLabel: string;
      description: string;
      status: string;
      statusLabel: string;
      meta: string | null;
      location: string | null;
      quantity: number | null;
      unit: string | null;
      product: string | null;
      holdReason: string | null;
      canDecide: boolean;
      canRemove: boolean;
      orderId: string | null;
      purchaseOrderId: string | null;
      convert?: {
        kind: string;
        label: string;
      };
      materialOrder?: {
        status: string;
        supplier: string;
      };
      receipt?: {
        canConfirm: boolean;
        unit: string;
        quantity: number | null;
        at: string | null;
        suggested: number | null;
      };
      request?: {
        kind: string;
        count: number;
        lengthFt: number | null;
        packageName: string | null;
        packageSize: number | null;
        unit: string;
        note: string | null;
      };
    }[];
  }[];
  source: {
    text: string | null;
    transcript: string | null;
    hasVoiceNote: boolean;
  } | null;
  photos: {
    id: string;
    url: string;
    caption: string | null;
    canRemove?: boolean;
  }[];
  summary: {
    released: number;
    total: number;
    note: string;
  };
  url: string;
}
/** Adds an exact catalog product and quantity to the reporting company's own draft as a material request. No price is read or saved. */
export function addFieldReportMaterial(input: AddFieldReportMaterialInput): Promise<AddFieldReportMaterialOutput> {
  const { id, ...rest } = input;
  return api.post<AddFieldReportMaterialOutput>(`/api/public/field-reports/${encodeURIComponent(String(id))}/materials`, rest);
}

export interface AddFieldReportPhotoInput {
  id: string;
  image: string;
  type: string;
}
export interface AddFieldReportPhotoOutput {
  id: string;
  projectId: string;
  projectName: string;
  date: string;
  number: string;
  crew: string;
  reviewer: string;
  status: string;
  stats: {
    value: string;
    label: string;
  }[];
  draft: {
    text: string;
    kinds: {
      key: string;
      label: string;
    }[];
    hasVoiceNote: boolean;
    transcript?: string | null;
    submitBlocker: string | null;
    catalogs?: {
      id: string;
      name: string;
    }[];
  } | null;
  canReview: boolean;
  items: {
    id: string;
    kind: string;
    kindLabel: string;
    description: string;
    status: string;
    statusLabel: string;
    meta: string | null;
    location: string | null;
    quantity: number | null;
    unit: string | null;
    product: string | null;
    holdReason: string | null;
    canDecide: boolean;
    canRemove: boolean;
    orderId: string | null;
    purchaseOrderId: string | null;
    convert?: {
      kind: string;
      label: string;
    };
    materialOrder?: {
      status: string;
      supplier: string;
    };
    receipt?: {
      canConfirm: boolean;
      unit: string;
      quantity: number | null;
      at: string | null;
      suggested: number | null;
    };
    request?: {
      kind: string;
      count: number;
      lengthFt: number | null;
      packageName: string | null;
      packageSize: number | null;
      unit: string;
      note: string | null;
    };
  }[];
  lanes: {
    key: string;
    title: string;
    description: string;
    items: {
      id: string;
      kind: string;
      kindLabel: string;
      description: string;
      status: string;
      statusLabel: string;
      meta: string | null;
      location: string | null;
      quantity: number | null;
      unit: string | null;
      product: string | null;
      holdReason: string | null;
      canDecide: boolean;
      canRemove: boolean;
      orderId: string | null;
      purchaseOrderId: string | null;
      convert?: {
        kind: string;
        label: string;
      };
      materialOrder?: {
        status: string;
        supplier: string;
      };
      receipt?: {
        canConfirm: boolean;
        unit: string;
        quantity: number | null;
        at: string | null;
        suggested: number | null;
      };
      request?: {
        kind: string;
        count: number;
        lengthFt: number | null;
        packageName: string | null;
        packageSize: number | null;
        unit: string;
        note: string | null;
      };
    }[];
  }[];
  source: {
    text: string | null;
    transcript: string | null;
    hasVoiceNote: boolean;
  } | null;
  photos: {
    id: string;
    url: string;
    caption: string | null;
    canRemove?: boolean;
  }[];
  summary: {
    released: number;
    total: number;
    note: string;
  };
  url: string;
}
/** Attaches one jobsite photo to the reporting company's own draft. */
export function addFieldReportPhoto(input: AddFieldReportPhotoInput): Promise<AddFieldReportPhotoOutput> {
  const { id, ...rest } = input;
  return api.post<AddFieldReportPhotoOutput>(`/api/public/field-reports/${encodeURIComponent(String(id))}/photos`, rest);
}

export interface AddOrderEquipmentInput {
  id: string;
  description: string;
  duration?: string;
  cost: number;
  markupPercent?: number;
}
export interface AddOrderEquipmentOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Adds equipment to an order, for the company that provides equipment on it. */
export function addOrderEquipment(input: AddOrderEquipmentInput): Promise<AddOrderEquipmentOutput> {
  const { id, ...rest } = input;
  return api.post<AddOrderEquipmentOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/equipment`, rest);
}

export interface AddOrderItemsInput {
  id: string;
  /**
   * @minItems 1
   * @maxItems 20
   */
  locationIds: string[];
  systemId: string;
  /**
   * @minItems 1
   * @maxItems 40
   */
  work: {
    scopeId?: string;
    fixId?: string;
    text?: string;
  }[];
  notes?: string;
  causeId: string;
  materialsNeeded: boolean;
  equipmentNeeded: boolean;
  materialsBy?: "general_contractor" | "subcontractor";
  equipmentBy?: "general_contractor" | "subcontractor";
}
export interface AddOrderItemsOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Adds scope items to an existing order from the step-by-step builder's choices, through the website's own add-items save; the order keeps its pricing model and recipient. */
export function addOrderItems(input: AddOrderItemsInput): Promise<AddOrderItemsOutput> {
  const { id, ...rest } = input;
  return api.post<AddOrderItemsOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/items`, rest);
}

export interface AddOrderLaborInput {
  id: string;
  itemId: string;
  mode: "hourly" | "lump_sum";
  date: string;
  hours?: number;
  workers?: number;
  days?: number;
  hoursPerDay?: number;
  rate?: number;
  flat?: number;
  markupPercent?: number;
}
export interface AddOrderLaborOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Adds one of the caller's company's own billable entries (hours or a flat rate) to an item of an order. */
export function addOrderLabor(input: AddOrderLaborInput): Promise<AddOrderLaborOutput> {
  const { id, ...rest } = input;
  return api.post<AddOrderLaborOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/labor`, rest);
}

export interface AddOrderMaterialInput {
  id: string;
  unit: string;
  description: string;
  quantity: number;
  unitCost?: number;
  markupPercent?: number;
}
export interface AddOrderMaterialOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Adds a material to an order, for the company that provides materials on it. */
export function addOrderMaterial(input: AddOrderMaterialInput): Promise<AddOrderMaterialOutput> {
  const { id, ...rest } = input;
  return api.post<AddOrderMaterialOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/materials`, rest);
}

export interface AddProjectOwnerBillingInput {
  id: string;
  number?: string;
  billed: number;
  collected?: number;
  billedAt: string;
  collectedAt?: string;
  notes?: string;
}
export interface AddProjectOwnerBillingOutput {
  project: {
    id: string;
    name: string;
  };
  price: number | null;
  priceNote: string;
  billed: number;
  collected: number;
  billings: {
    id: string;
    number: string | null;
    billed: number;
    collected: number;
    billedAt: string;
    collectedAt: string | null;
    notes: string | null;
    fullyCollected: boolean;
  }[];
  url: string;
}
/** Records one amount the General Contractor billed the owner, and what was collected on it. */
export function addProjectOwnerBilling(input: AddProjectOwnerBillingInput): Promise<AddProjectOwnerBillingOutput> {
  const { id, ...rest } = input;
  return api.post<AddProjectOwnerBillingOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/owner`, rest);
}

export interface AnswerRfiInput {
  id: string;
  answer: string;
}
export interface AnswerRfiOutput {
  id: string;
  number: string;
  title: string;
  question: string;
  status: string;
  statusLabel: string;
  tone: "green" | "amber" | "red" | "neutral" | "__unknown__";
  urgencyLabel: string | null;
  fromCompany: string | null;
  toCompany: string | null;
  dueDate: string | null;
  yourMove: boolean;
  projectId: string;
  projectName: string;
  urgency: string;
  askedAt: string | null;
  answer: string | null;
  answeredAt: string | null;
  blockedOrders: {
    id: string;
    number: string;
    title: string;
  }[];
  actions: {
    canAnswer: boolean;
    canClose: boolean;
    canVoid: boolean;
  };
  url: string;
}
/** Answers an open RFI sent to the caller's company. */
export function answerRfi(input: AnswerRfiInput): Promise<AnswerRfiOutput> {
  const { id, ...rest } = input;
  return api.post<AnswerRfiOutput>(`/api/public/rfis/${encodeURIComponent(String(id))}/answer`, rest).then((data) => _knownEnums(data, {"props":{"tone":{"enum":["green","amber","red","neutral"]}}}) as AnswerRfiOutput);
}

export interface ApproveInvoiceInput {
  id: string;
}
export interface ApproveInvoiceOutput {
  id: string;
  number: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  toCompany: string | null;
  sentByMe: boolean;
  receivedByMe: boolean;
  total: number;
  subtotal: number | null;
  retainage: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  submittedAt: string | null;
  approvedAt?: string | null;
  notes: string | null;
  rejectionReason: string | null;
  voidReason: string | null;
  paymentSent: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  paymentReceived: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  lines: {
    id: string;
    description: string;
    amount: number;
    note: string | null;
    rejectionReason: string | null;
  }[];
  history: {
    id: string;
    label: string;
    at: string | null;
    company: string | null;
    payment: {
      date: string | null;
      method: string | null;
      reference: string | null;
      note: string | null;
    };
    reason: string | null;
  }[];
  documentUrl: string | null;
  actions: {
    canApprove: boolean;
    canReject: boolean;
    canRecordSent: boolean;
    canConfirmReceived: boolean;
    canRemoveSent: boolean;
    canRemoveReceived: boolean;
    canRejectLines?: boolean;
    canSubmit?: boolean;
    canEdit?: boolean;
    canDelete?: boolean;
    canRevise?: boolean;
    canVoid?: boolean;
    canEditSchedule?: boolean;
    canReviseSchedule?: boolean;
  };
  url: string;
}
/** Approves every line of a submitted invoice sent to the signed-in person's company. */
export function approveInvoice(input: ApproveInvoiceInput): Promise<ApproveInvoiceOutput> {
  const { id, ...rest } = input;
  return api.post<ApproveInvoiceOutput>(`/api/public/invoices/${encodeURIComponent(String(id))}/approve`, rest);
}

export interface ApproveOrderInput {
  id: string;
  billOwner?: boolean;
  ownerMarkupPercent?: number;
  notBilledReason?: string;
}
export interface ApproveOrderOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Approves an order waiting on the signed-in person's company, through the website's own approval rules. */
export function approveOrder(input: ApproveOrderInput): Promise<ApproveOrderOutput> {
  const { id, ...rest } = input;
  return api.post<ApproveOrderOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/approve`, rest);
}

export interface AskFieldReportNowInput {
  id: string;
}
export interface AskFieldReportNowOutput {
  message: string;
  sent: boolean;
}
/** Asks for today's Field Report now, for a request the caller's company set up. */
export function askFieldReportNow(input: AskFieldReportNowInput): Promise<AskFieldReportNowOutput> {
  const { id, ...rest } = input;
  return api.post<AskFieldReportNowOutput>(`/api/public/field-report-requests/${encodeURIComponent(String(id))}/ask`, rest);
}

export interface BrowseFieldReportCatalogInput {
  id: string;
  supplierId: string;
  search?: string;
  category?: string;
  type?: string;
  filters?: {
    [k: string]: string | undefined;
  };
  /**
   * @maxItems 20
   */
  passed?: string[];
  showAll?: boolean;
}
export interface BrowseFieldReportCatalogOutput {
  view: string;
  title: string;
  caption: string | null;
  categories: {
    key: string;
    name: string;
    count: number;
  }[];
  recent: {
    id: string;
    sku: string;
    name: string;
    detail: string | null;
    description: string | null;
    unit: string;
    packageName: string | null;
    packageSize: number | null;
    engineered: boolean;
    image?: {
      url: string;
      label: string | null;
      alt: string;
    } | null;
  }[];
  types: {
    value: string;
    label: string;
    count: number;
  }[];
  choice: {
    field: string;
    options: {
      value: string;
      label: string;
      count: number;
    }[];
    total: number;
  } | null;
  filters: {
    [k: string]: string | undefined;
  };
  passed: string[];
  applied: {
    label: string;
    value: string;
  }[];
  products: {
    id: string;
    sku: string;
    name: string;
    detail: string | null;
    description: string | null;
    unit: string;
    packageName: string | null;
    packageSize: number | null;
    engineered: boolean;
    image?: {
      url: string;
      label: string | null;
      alt: string;
    } | null;
  }[];
}
/** One screen of a catalog for a material request on the reporting company's own draft: categories, a type list, the next question, or the matching products. No price. */
export function browseFieldReportCatalog(input: BrowseFieldReportCatalogInput): Promise<BrowseFieldReportCatalogOutput> {
  const { id, ...rest } = input;
  return api.get<BrowseFieldReportCatalogOutput>(`/api/public/field-reports/${encodeURIComponent(String(id))}/catalog` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface BrowsePurchaseOrderCatalogInput {
  id: string;
  supplierId: string;
  search?: string;
  category?: string;
  type?: string;
  filters?: {
    [k: string]: string | undefined;
  };
  /**
   * @maxItems 20
   */
  passed?: string[];
  showAll?: boolean;
}
export interface BrowsePurchaseOrderCatalogOutput {
  view: string;
  title: string;
  caption: string | null;
  categories: {
    key: string;
    name: string;
    count: number;
  }[];
  recent: {
    id: string;
    sku: string;
    name: string;
    detail: string | null;
    description: string | null;
    unit: string;
    packageName: string | null;
    packageSize: number | null;
    engineered: boolean;
    image?: {
      url: string;
      label: string | null;
      alt: string;
    } | null;
  }[];
  types: {
    value: string;
    label: string;
    count: number;
  }[];
  choice: {
    field: string;
    options: {
      value: string;
      label: string;
      count: number;
    }[];
    total: number;
  } | null;
  filters: {
    [k: string]: string | undefined;
  };
  passed: string[];
  applied: {
    label: string;
    value: string;
  }[];
  products: {
    id: string;
    sku: string;
    name: string;
    detail: string | null;
    description: string | null;
    unit: string;
    packageName: string | null;
    packageSize: number | null;
    engineered: boolean;
    image?: {
      url: string;
      label: string | null;
      alt: string;
    } | null;
  }[];
}
/** One screen of a supplier's catalog: categories, a type list, the next question of the step-by-step filter, or the matching products. */
export function browsePurchaseOrderCatalog(input: BrowsePurchaseOrderCatalogInput): Promise<BrowsePurchaseOrderCatalogOutput> {
  const { id, ...rest } = input;
  return api.get<BrowsePurchaseOrderCatalogOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/purchase-order-catalog` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface CancelCompanyInviteInput {
  id: string;
}
export interface CancelCompanyInviteOutput {
  company: {
    id: string;
    name: string;
  } | null;
  canManage: boolean;
  isAdmin: boolean;
  allowJoinRequests: boolean;
  joinRequests: {
    id: string;
    name: string;
    detail: string;
  }[];
  members: {
    id: string;
    userId: string;
    name: string;
    email: string;
    jobTitle: string | null;
    role: string;
    roleLabel: string;
    mark: string | null;
    isSelf: boolean;
    seesEverything: boolean;
    scope: "org" | "assigned" | "__unknown__";
    projectsLine: string | null;
    assignedProjectIds: string[];
    permissions: {
      key: string;
      label: string;
      description: string;
      value: boolean;
    }[];
    canEdit: boolean;
    canChangeRole: boolean;
  }[];
  invites: {
    id: string;
    email: string;
    detail: string;
  }[];
  roles: {
    value: string;
    label: string;
  }[];
  jobTitles: string[];
  projects: {
    id: string;
    name: string;
    people: number;
  }[];
}
/** Cancels a pending invitation to the caller's company. */
export function cancelCompanyInvite(input: CancelCompanyInviteInput): Promise<CancelCompanyInviteOutput> {
  const { id, ...rest } = input;
  return api.delete<CancelCompanyInviteOutput>(`/api/public/company-team/invites/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"members":{"items":{"props":{"scope":{"enum":["org","assigned"]}}}}}}) as CancelCompanyInviteOutput);
}

export interface CheckProjectInviteEmailInput {
  email: string;
}
export interface CheckProjectInviteEmailOutput {
  problem: string | null;
}
/** Whether a company can be invited to a new project by this email. Saves nothing. */
export function checkProjectInviteEmail(input: CheckProjectInviteEmailInput): Promise<CheckProjectInviteEmailOutput> {
  return api.post<CheckProjectInviteEmailOutput>(`/api/public/project-create/invite-check`, input);
}

export interface CloseRfiInput {
  id: string;
}
export interface CloseRfiOutput {
  id: string;
  number: string;
  title: string;
  question: string;
  status: string;
  statusLabel: string;
  tone: "green" | "amber" | "red" | "neutral" | "__unknown__";
  urgencyLabel: string | null;
  fromCompany: string | null;
  toCompany: string | null;
  dueDate: string | null;
  yourMove: boolean;
  projectId: string;
  projectName: string;
  urgency: string;
  askedAt: string | null;
  answer: string | null;
  answeredAt: string | null;
  blockedOrders: {
    id: string;
    number: string;
    title: string;
  }[];
  actions: {
    canAnswer: boolean;
    canClose: boolean;
    canVoid: boolean;
  };
  url: string;
}
/** Closes an answered RFI. */
export function closeRfi(input: CloseRfiInput): Promise<CloseRfiOutput> {
  const { id, ...rest } = input;
  return api.post<CloseRfiOutput>(`/api/public/rfis/${encodeURIComponent(String(id))}/close`, rest).then((data) => _knownEnums(data, {"props":{"tone":{"enum":["green","amber","red","neutral"]}}}) as CloseRfiOutput);
}

export interface ConfirmFieldReportDeliveryInput {
  id: string;
  quantity: number;
}
export interface ConfirmFieldReportDeliveryOutput {
  id: string;
  projectId: string;
  projectName: string;
  date: string;
  number: string;
  crew: string;
  reviewer: string;
  status: string;
  stats: {
    value: string;
    label: string;
  }[];
  draft: {
    text: string;
    kinds: {
      key: string;
      label: string;
    }[];
    hasVoiceNote: boolean;
    transcript?: string | null;
    submitBlocker: string | null;
    catalogs?: {
      id: string;
      name: string;
    }[];
  } | null;
  canReview: boolean;
  items: {
    id: string;
    kind: string;
    kindLabel: string;
    description: string;
    status: string;
    statusLabel: string;
    meta: string | null;
    location: string | null;
    quantity: number | null;
    unit: string | null;
    product: string | null;
    holdReason: string | null;
    canDecide: boolean;
    canRemove: boolean;
    orderId: string | null;
    purchaseOrderId: string | null;
    convert?: {
      kind: string;
      label: string;
    };
    materialOrder?: {
      status: string;
      supplier: string;
    };
    receipt?: {
      canConfirm: boolean;
      unit: string;
      quantity: number | null;
      at: string | null;
      suggested: number | null;
    };
    request?: {
      kind: string;
      count: number;
      lengthFt: number | null;
      packageName: string | null;
      packageSize: number | null;
      unit: string;
      note: string | null;
    };
  }[];
  lanes: {
    key: string;
    title: string;
    description: string;
    items: {
      id: string;
      kind: string;
      kindLabel: string;
      description: string;
      status: string;
      statusLabel: string;
      meta: string | null;
      location: string | null;
      quantity: number | null;
      unit: string | null;
      product: string | null;
      holdReason: string | null;
      canDecide: boolean;
      canRemove: boolean;
      orderId: string | null;
      purchaseOrderId: string | null;
      convert?: {
        kind: string;
        label: string;
      };
      materialOrder?: {
        status: string;
        supplier: string;
      };
      receipt?: {
        canConfirm: boolean;
        unit: string;
        quantity: number | null;
        at: string | null;
        suggested: number | null;
      };
      request?: {
        kind: string;
        count: number;
        lengthFt: number | null;
        packageName: string | null;
        packageSize: number | null;
        unit: string;
        note: string | null;
      };
    }[];
  }[];
  source: {
    text: string | null;
    transcript: string | null;
    hasVoiceNote: boolean;
  } | null;
  photos: {
    id: string;
    url: string;
    caption: string | null;
    canRemove?: boolean;
  }[];
  summary: {
    released: number;
    total: number;
    note: string;
  };
  url: string;
}
/** One of the report's own companies records how much of a material request arrived on site, once the supplier has the order. */
export function confirmFieldReportDelivery(input: ConfirmFieldReportDeliveryInput): Promise<ConfirmFieldReportDeliveryOutput> {
  const { id, ...rest } = input;
  return api.post<ConfirmFieldReportDeliveryOutput>(`/api/public/field-report-items/${encodeURIComponent(String(id))}/receipt`, rest);
}

export interface ConfirmInvoicePaymentReceivedInput {
  id: string;
  date: string;
  method?: string;
  reference?: string;
  note?: string;
}
export interface ConfirmInvoicePaymentReceivedOutput {
  id: string;
  number: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  toCompany: string | null;
  sentByMe: boolean;
  receivedByMe: boolean;
  total: number;
  subtotal: number | null;
  retainage: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  submittedAt: string | null;
  approvedAt?: string | null;
  notes: string | null;
  rejectionReason: string | null;
  voidReason: string | null;
  paymentSent: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  paymentReceived: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  lines: {
    id: string;
    description: string;
    amount: number;
    note: string | null;
    rejectionReason: string | null;
  }[];
  history: {
    id: string;
    label: string;
    at: string | null;
    company: string | null;
    payment: {
      date: string | null;
      method: string | null;
      reference: string | null;
      note: string | null;
    };
    reason: string | null;
  }[];
  documentUrl: string | null;
  actions: {
    canApprove: boolean;
    canReject: boolean;
    canRecordSent: boolean;
    canConfirmReceived: boolean;
    canRemoveSent: boolean;
    canRemoveReceived: boolean;
    canRejectLines?: boolean;
    canSubmit?: boolean;
    canEdit?: boolean;
    canDelete?: boolean;
    canRevise?: boolean;
    canVoid?: boolean;
    canEditSchedule?: boolean;
    canReviseSchedule?: boolean;
  };
  url: string;
}
/** The company that issued the invoice confirms it received payment, which marks the invoice paid. */
export function confirmInvoicePaymentReceived(input: ConfirmInvoicePaymentReceivedInput): Promise<ConfirmInvoicePaymentReceivedOutput> {
  const { id, ...rest } = input;
  return api.post<ConfirmInvoicePaymentReceivedOutput>(`/api/public/invoices/${encodeURIComponent(String(id))}/payment-received`, rest);
}

export interface ConvertFieldReportItemInput {
  id: string;
}
export interface ConvertFieldReportItemOutput {
  report: {
    id: string;
    projectId: string;
    projectName: string;
    date: string;
    number: string;
    crew: string;
    reviewer: string;
    status: string;
    stats: {
      value: string;
      label: string;
    }[];
    draft: {
      text: string;
      kinds: {
        key: string;
        label: string;
      }[];
      hasVoiceNote: boolean;
      transcript?: string | null;
      submitBlocker: string | null;
      catalogs?: {
        id: string;
        name: string;
      }[];
    } | null;
    canReview: boolean;
    items: {
      id: string;
      kind: string;
      kindLabel: string;
      description: string;
      status: string;
      statusLabel: string;
      meta: string | null;
      location: string | null;
      quantity: number | null;
      unit: string | null;
      product: string | null;
      holdReason: string | null;
      canDecide: boolean;
      canRemove: boolean;
      orderId: string | null;
      purchaseOrderId: string | null;
      convert?: {
        kind: string;
        label: string;
      };
      materialOrder?: {
        status: string;
        supplier: string;
      };
      receipt?: {
        canConfirm: boolean;
        unit: string;
        quantity: number | null;
        at: string | null;
        suggested: number | null;
      };
      request?: {
        kind: string;
        count: number;
        lengthFt: number | null;
        packageName: string | null;
        packageSize: number | null;
        unit: string;
        note: string | null;
      };
    }[];
    lanes: {
      key: string;
      title: string;
      description: string;
      items: {
        id: string;
        kind: string;
        kindLabel: string;
        description: string;
        status: string;
        statusLabel: string;
        meta: string | null;
        location: string | null;
        quantity: number | null;
        unit: string | null;
        product: string | null;
        holdReason: string | null;
        canDecide: boolean;
        canRemove: boolean;
        orderId: string | null;
        purchaseOrderId: string | null;
        convert?: {
          kind: string;
          label: string;
        };
        materialOrder?: {
          status: string;
          supplier: string;
        };
        receipt?: {
          canConfirm: boolean;
          unit: string;
          quantity: number | null;
          at: string | null;
          suggested: number | null;
        };
        request?: {
          kind: string;
          count: number;
          lengthFt: number | null;
          packageName: string | null;
          packageSize: number | null;
          unit: string;
          note: string | null;
        };
      }[];
    }[];
    source: {
      text: string | null;
      transcript: string | null;
      hasVoiceNote: boolean;
    } | null;
    photos: {
      id: string;
      url: string;
      caption: string | null;
      canRemove?: boolean;
    }[];
    summary: {
      released: number;
      total: number;
      note: string;
    };
    url: string;
  };
  orderId: string | null;
  purchaseOrderId: string | null;
  message: string;
}
/** The reviewing company turns an extra-work item into a draft work order, or a material item into a draft material order, through the website's own saves. */
export function convertFieldReportItem(input: ConvertFieldReportItemInput): Promise<ConvertFieldReportItemOutput> {
  const { id, ...rest } = input;
  return api.post<ConvertFieldReportItemOutput>(`/api/public/field-report-items/${encodeURIComponent(String(id))}/convert`, rest);
}

export interface CreateDescribedOrderInput {
  id: string;
  title: string;
  document: "CO" | "WO";
  pricing: "fixed" | "tm" | "nte";
  recipientId: string;
  materialsBy?: "general_contractor" | "subcontractor";
  equipmentBy?: "general_contractor" | "subcontractor";
  /**
   * @minItems 1
   * @maxItems 12
   */
  lines: {
    index: number;
    title: string;
    details: string;
  }[];
}
export interface CreateDescribedOrderOutput {
  id: string;
  number: string | null;
  document: string;
}
/** Creates a draft change order or work order from a described change and the person's edits to its scope items. */
export function createDescribedOrder(input: CreateDescribedOrderInput): Promise<CreateDescribedOrderOutput> {
  const { id, ...rest } = input;
  return api.post<CreateDescribedOrderOutput>(`/api/public/order-drafts/${encodeURIComponent(String(id))}/create`, rest);
}

export interface CreateOrderInput {
  id: string;
  /**
   * @minItems 1
   * @maxItems 20
   */
  locationIds: string[];
  systemId: string;
  /**
   * @minItems 1
   * @maxItems 40
   */
  work: {
    scopeId?: string;
    fixId?: string;
    text?: string;
  }[];
  notes?: string;
  causeId: string;
  pricing: "fixed" | "tm" | "nte";
  materialsNeeded: boolean;
  equipmentNeeded: boolean;
  materialsBy?: "general_contractor" | "subcontractor";
  equipmentBy?: "general_contractor" | "subcontractor";
  recipientId?: string;
  crewId?: string;
  rfiId?: string;
}
export interface CreateOrderOutput {
  id: string;
  number: string | null;
  document: string;
}
/** Creates a draft change order or work order from the step-by-step builder's choices, through the website's own checks and save step. */
export function createOrder(input: CreateOrderInput): Promise<CreateOrderOutput> {
  const { id, ...rest } = input;
  return api.post<CreateOrderOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/orders`, rest);
}

export interface CreateProjectInput {
  basics: {
    name: string;
    address: string;
    city: string;
    state: string;
    zip: string;
    startDate: string | null;
  };
  /**
   * @maxItems 30
   */
  team: {
    key: string;
    orgId: string | null;
    companyName: string;
    contactName: string;
    contactEmail: string;
    role: "General Contractor" | "Subcontractor" | "Crew" | "Supplier";
    trade: string | null;
    tradeCustom: string;
  }[];
  selfPerform: boolean;
  mode: "fixed" | "tm";
  building: {
    materialResponsibility: "GC" | "TC" | "SPLIT";
    buildingType: string;
    stories: number;
    foundationType: "Slab" | "Crawl Space" | "Basement" | "";
    basementType: "Walkout" | "Garden Level" | "Standard" | null;
    basementFinish: "Finished" | "Unfinished" | "Partially Finished" | null;
    garageType: "Attached" | "Detached" | "None";
    sidingIncluded: boolean;
    /**
     * @maxItems 10
     */
    sidingMaterials: string[];
    totalSqft: number | null;
  };
  buildingType: "custom_home" | "track_home" | "townhome" | "apartments_mf" | "hotel" | "senior_living" | null;
  otherLabel: string | null;
  answers: {
    [k: string]:
      | string
      | number
      | boolean
      | null
      | {
          enabled: boolean;
          percent?: number | "";
          /**
           * @maxItems 120
           */
          floors?: string[];
          subtype?: string;
        }
      | undefined;
  };
  scopeBoundaries: {
    building_scope:
      "complete" | "shell_only" | "interior_only" | "addition_vertical" | "addition_horizontal" | "specific";
    exterior_walls: "self" | "by_others_concrete" | "by_others_cmu" | "by_others_tilt" | "by_others_steel" | "na";
    interior_partitions: "full" | "partial" | "none";
    roof_structure: "trusses" | "rafters" | "steel_joist" | "by_others";
    roof_covering: boolean;
    /**
     * @maxItems 4
     */
    envelope_layers: ("sheathing" | "wrb" | "insulation" | "siding")[];
    mep_backout: boolean;
    ground_floor: "framed_self" | "slab_by_others" | "podium_by_others" | "na";
    upper_floors: "framed_self" | "ijoist_self" | "steel_by_others" | "concrete_by_others" | "na";
    stair_framing: boolean;
    /**
     * @maxItems 99
     */
    framed_floors: number[] | null;
  } | null;
}
export interface CreateProjectOutput {
  projectId: string;
  message: string;
}
/** Creates a project from the New Project steps, with its building details or setup records, and invites its team. */
export function createProject(input: CreateProjectInput): Promise<CreateProjectOutput> {
  return api.post<CreateProjectOutput>(`/api/public/project-create/save`, input);
}

export interface CreateProposalInput {
  /**
   * @minItems 1
   * @maxItems 60
   */
  orderIds: string[];
  title: string;
  intro: string;
  validityDays: number;
  paymentTerms: string;
  markupPercent: number;
  taxPercent: number;
  recipientId?: string;
  clientName: string;
  clientCompany: string;
  clientEmail: string;
  clientPhone: string;
  clientAddress: string;
  siteAddress: string;
  scopeNotes: string;
  exclusions: string;
  termsText: string;
  depositNote: string;
  scopeType: "labor_only" | "labor_materials" | "labor_materials_equipment";
  showNumbers: boolean;
  /**
   * @maxItems 20
   */
  milestones: {
    label: string;
    due?: string;
    basis: "percent" | "amount";
    percent: number;
    amount: number;
  }[];
  id: string;
}
export interface CreateProposalOutput {
  id: string;
  number: string;
  status: string;
  statusLabel: string;
  title: string;
  items: number;
  client: string;
  schedule: string | null;
  total: number;
  next: {
    status: string;
    label: string;
  } | null;
}
/** Saves a new quote bundling work orders, through the website builder's own checks and save; every amount is priced on the server. */
export function createProposal(input: CreateProposalInput): Promise<CreateProposalOutput> {
  const { id, ...rest } = input;
  return api.post<CreateProposalOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/proposals`, rest);
}

export interface CreatePurchaseOrderInput {
  id: string;
  send?: boolean;
  supplierId: string;
  deliveryDay?: string;
  notes?: string;
  taxPercent?: number;
  pack?: {
    estimateId: string;
    name: string;
  };
  packModified?: boolean;
  /**
   * @maxItems 500
   */
  lines: {
    key: string;
    catalogItemId?: string;
    estimateItemId?: string;
    lineId?: string;
    byPackage?: boolean;
    count: number;
    lengthFt?: number;
    note?: string;
  }[];
}
export interface CreatePurchaseOrderOutput {
  id: string;
  number: string;
  message: string;
  sent: boolean;
}
/** Creates a draft purchase order from the builder's choices through the website's own save, and sends it when asked. */
export function createPurchaseOrder(input: CreatePurchaseOrderInput): Promise<CreatePurchaseOrderOutput> {
  const { id, ...rest } = input;
  return api.post<CreatePurchaseOrderOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/purchase-orders`, rest);
}

export interface CreatePurchaseOrderInvoiceInput {
  id: string;
  number?: string;
  periodStart: string;
  periodEnd: string;
  contractId?: string;
  markup?: {
    type: "percent" | "flat";
    value: number;
  };
}
export interface CreatePurchaseOrderInvoiceOutput {
  invoiceId: string;
  number: string;
  message: string;
}
/** Saves a draft invoice from a purchase order: a supplier's for a delivered order, or a Subcontractor's bill to the General Contractor. */
export function createPurchaseOrderInvoice(input: CreatePurchaseOrderInvoiceInput): Promise<CreatePurchaseOrderInvoiceOutput> {
  const { id, ...rest } = input;
  return api.post<CreatePurchaseOrderInvoiceOutput>(`/api/public/purchase-orders/${encodeURIComponent(String(id))}/invoice`, rest);
}

export interface CreateReminderInput {
  title: string;
  dueAt: string;
  projectId: string | null;
}
export interface CreateReminderOutput {
  reminders: {
    id: string;
    title: string;
    dueAt: string;
    project: string | null;
  }[];
  projects: {
    id: string;
    name: string;
  }[];
  canAdd: boolean;
}
/** Adds a reminder for the caller, optionally tied to a project. */
export function createReminder(input: CreateReminderInput): Promise<CreateReminderOutput> {
  return api.post<CreateReminderOutput>(`/api/public/reminders`, input);
}

export interface CreateReturnInput {
  id: string;
  supplierId: string;
  /**
   * @minItems 1
   * @maxItems 200
   */
  items: {
    lineId: string;
    qty: number;
    reason: "Extra" | "Wrong" | "Estimate Over" | "Damaged" | "Other";
    wrongType: "Supplier Error" | "Contractor Error" | null;
    reasonNotes: string;
    condition: "New Unopened" | "New Opened" | "Good" | "Damaged" | "Wet" | "Cut" | "Painted" | "Mixed" | "Unknown";
    conditionNotes: string;
  }[];
  pickupType: "Supplier Pickup" | "Contractor Drop-off";
  urgency: "Standard" | "Priority" | "Urgent" | "Emergency";
  pickupDate: string | null;
  contactName: string;
  contactPhone: string;
  instructions: string;
}
export interface CreateReturnOutput {
  id: string;
  number: string;
  status: string;
  statusLabel: string;
  tone: "green" | "amber" | "red" | "neutral" | "__unknown__";
  reasonLine: string;
  itemCount: number;
  pickupDate: string | null;
  urgency: string | null;
  credit: string | null;
  projectId: string;
  projectName: string;
  headerLine: string;
  supplierName: string | null;
  createdByName: string | null;
  logistics: {
    label: string;
    value: string;
  }[];
  items: {
    id: string;
    description: string;
    reason: string | null;
    qty: number;
    qtyOf: number | null;
    uom: string;
    condition: string;
    conditionNotes: string | null;
    returnable: string;
    returnableTone: "green" | "amber" | "red" | "neutral" | "__unknown__";
    nonreturnableReason: string | null;
    originalPrice: string | null;
    unitCredit: string | null;
    lineTotal: string | null;
  }[];
  money: {
    subtotal: string;
    restockingLabel: string;
    restocking: string;
    net: string;
    pending: boolean;
  } | null;
  actions: {
    canSubmit: boolean;
    canDelete: boolean;
    canRemind: boolean;
    canBeginReview: boolean;
    canReview: boolean;
    canSchedule: boolean;
    canMarkPickedUp: boolean;
    canPrice: boolean;
    canClose: boolean;
  };
  review:
    | {
        id: string;
        description: string;
        detail: string;
        requested: number;
        uom: string;
        flag: string;
        reason: string;
        acceptedQty: number;
        unitCredit: number;
      }[]
    | null;
  pricing:
    | {
        id: string;
        description: string;
        qty: number;
        unitPrice: number;
      }[]
    | null;
  url: string;
}
/** Submits a return of delivered material to a supplier on the project. */
export function createReturn(input: CreateReturnInput): Promise<CreateReturnOutput> {
  const { id, ...rest } = input;
  return api.post<CreateReturnOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/returns`, rest).then((data) => _knownEnums(data, {"props":{"tone":{"enum":["green","amber","red","neutral"]},"items":{"items":{"props":{"returnableTone":{"enum":["green","amber","red","neutral"]}}}}}}) as CreateReturnOutput);
}

export interface CreateRfiInput {
  id: string;
  title: string;
  question: string;
  urgency: "low" | "normal" | "high" | "critical";
  toCompanyId: string;
  dueDate?: string | null;
}
export interface CreateRfiOutput {
  id: string;
  number: string;
  title: string;
  question: string;
  status: string;
  statusLabel: string;
  tone: "green" | "amber" | "red" | "neutral" | "__unknown__";
  urgencyLabel: string | null;
  fromCompany: string | null;
  toCompany: string | null;
  dueDate: string | null;
  yourMove: boolean;
  projectId: string;
  projectName: string;
  urgency: string;
  askedAt: string | null;
  answer: string | null;
  answeredAt: string | null;
  blockedOrders: {
    id: string;
    number: string;
    title: string;
  }[];
  actions: {
    canAnswer: boolean;
    canClose: boolean;
    canVoid: boolean;
  };
  url: string;
}
/** Asks another company on the project a question. */
export function createRfi(input: CreateRfiInput): Promise<CreateRfiOutput> {
  const { id, ...rest } = input;
  return api.post<CreateRfiOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/rfis`, rest).then((data) => _knownEnums(data, {"props":{"tone":{"enum":["green","amber","red","neutral"]}}}) as CreateRfiOutput);
}

export interface DecideFieldReportItemInput {
  id: string;
  decision: "release" | "hold";
  reason?: string;
}
export interface DecideFieldReportItemOutput {
  id: string;
  projectId: string;
  projectName: string;
  date: string;
  number: string;
  crew: string;
  reviewer: string;
  status: string;
  stats: {
    value: string;
    label: string;
  }[];
  draft: {
    text: string;
    kinds: {
      key: string;
      label: string;
    }[];
    hasVoiceNote: boolean;
    transcript?: string | null;
    submitBlocker: string | null;
    catalogs?: {
      id: string;
      name: string;
    }[];
  } | null;
  canReview: boolean;
  items: {
    id: string;
    kind: string;
    kindLabel: string;
    description: string;
    status: string;
    statusLabel: string;
    meta: string | null;
    location: string | null;
    quantity: number | null;
    unit: string | null;
    product: string | null;
    holdReason: string | null;
    canDecide: boolean;
    canRemove: boolean;
    orderId: string | null;
    purchaseOrderId: string | null;
    convert?: {
      kind: string;
      label: string;
    };
    materialOrder?: {
      status: string;
      supplier: string;
    };
    receipt?: {
      canConfirm: boolean;
      unit: string;
      quantity: number | null;
      at: string | null;
      suggested: number | null;
    };
    request?: {
      kind: string;
      count: number;
      lengthFt: number | null;
      packageName: string | null;
      packageSize: number | null;
      unit: string;
      note: string | null;
    };
  }[];
  lanes: {
    key: string;
    title: string;
    description: string;
    items: {
      id: string;
      kind: string;
      kindLabel: string;
      description: string;
      status: string;
      statusLabel: string;
      meta: string | null;
      location: string | null;
      quantity: number | null;
      unit: string | null;
      product: string | null;
      holdReason: string | null;
      canDecide: boolean;
      canRemove: boolean;
      orderId: string | null;
      purchaseOrderId: string | null;
      convert?: {
        kind: string;
        label: string;
      };
      materialOrder?: {
        status: string;
        supplier: string;
      };
      receipt?: {
        canConfirm: boolean;
        unit: string;
        quantity: number | null;
        at: string | null;
        suggested: number | null;
      };
      request?: {
        kind: string;
        count: number;
        lengthFt: number | null;
        packageName: string | null;
        packageSize: number | null;
        unit: string;
        note: string | null;
      };
    }[];
  }[];
  source: {
    text: string | null;
    transcript: string | null;
    hasVoiceNote: boolean;
  } | null;
  photos: {
    id: string;
    url: string;
    caption: string | null;
    canRemove?: boolean;
  }[];
  summary: {
    released: number;
    total: number;
    note: string;
  };
  url: string;
}
/** The reviewing company releases one item to the project or holds it back with a reason, through the website's own decision. */
export function decideFieldReportItem(input: DecideFieldReportItemInput): Promise<DecideFieldReportItemOutput> {
  const { id, ...rest } = input;
  return api.post<DecideFieldReportItemOutput>(`/api/public/field-report-items/${encodeURIComponent(String(id))}`, rest);
}

export interface DecideJoinRequestInput {
  id: string;
  approve: boolean;
}
export interface DecideJoinRequestOutput {
  company: {
    id: string;
    name: string;
  } | null;
  canManage: boolean;
  isAdmin: boolean;
  allowJoinRequests: boolean;
  joinRequests: {
    id: string;
    name: string;
    detail: string;
  }[];
  members: {
    id: string;
    userId: string;
    name: string;
    email: string;
    jobTitle: string | null;
    role: string;
    roleLabel: string;
    mark: string | null;
    isSelf: boolean;
    seesEverything: boolean;
    scope: "org" | "assigned" | "__unknown__";
    projectsLine: string | null;
    assignedProjectIds: string[];
    permissions: {
      key: string;
      label: string;
      description: string;
      value: boolean;
    }[];
    canEdit: boolean;
    canChangeRole: boolean;
  }[];
  invites: {
    id: string;
    email: string;
    detail: string;
  }[];
  roles: {
    value: string;
    label: string;
  }[];
  jobTitles: string[];
  projects: {
    id: string;
    name: string;
    people: number;
  }[];
}
/** Approves or declines a person's request to join the caller's company. */
export function decideJoinRequest(input: DecideJoinRequestInput): Promise<DecideJoinRequestOutput> {
  const { id, ...rest } = input;
  return api.post<DecideJoinRequestOutput>(`/api/public/company-team/join-requests/${encodeURIComponent(String(id))}`, rest).then((data) => _knownEnums(data, {"props":{"members":{"items":{"props":{"scope":{"enum":["org","assigned"]}}}}}}) as DecideJoinRequestOutput);
}

export interface DeclineInvitationInput {
  projectId: string;
}
export interface DeclineInvitationOutput {
  projectId: string;
  projectName: string;
  address: string | null;
  invitedBy: string | null;
  role: string;
  company: string | null;
  invitedAt: string | null;
  status: string;
  canDecide: boolean;
  note: string | null;
}
/** Declines a project invitation for the signed-in person's company, through the website's own step. */
export function declineInvitation(input: DeclineInvitationInput): Promise<DeclineInvitationOutput> {
  const { projectId, ...rest } = input;
  return api.post<DeclineInvitationOutput>(`/api/public/invitations/${encodeURIComponent(String(projectId))}/decline`, rest);
}

export interface DeleteFieldReportDraftInput {
  id: string;
}
export interface DeleteFieldReportDraftOutput {
  deleted: boolean;
}
/** Deletes the reporting company's own unsubmitted draft with its items, photos and voice note. */
export function deleteFieldReportDraft(input: DeleteFieldReportDraftInput): Promise<DeleteFieldReportDraftOutput> {
  const { id, ...rest } = input;
  return api.delete<DeleteFieldReportDraftOutput>(`/api/public/field-reports/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface DeleteFieldReportRequestInput {
  id: string;
}
export interface DeleteFieldReportRequestOutput {
  sent: {
    id: string;
    direction: "sent" | "received" | "__unknown__";
    company: string;
    detail: string;
    projectId: string;
    project: string;
    targetCompanyId: string;
    kind: string;
    kindLabel: string;
    when: string;
    channels: string[];
    textsNotSetUp: boolean;
    status: {
      label: string;
      tone: "green" | "amber" | "neutral" | "__unknown__";
    };
    enabled: boolean;
    recipientUserId: string | null;
    days: number[];
    sendTime: string;
    viaText: boolean;
    viaEmail: boolean;
    skipIfSubmitted: boolean;
    followupTime: string | null;
  }[];
  received: {
    id: string;
    direction: "sent" | "received" | "__unknown__";
    company: string;
    detail: string;
    projectId: string;
    project: string;
    targetCompanyId: string;
    kind: string;
    kindLabel: string;
    when: string;
    channels: string[];
    textsNotSetUp: boolean;
    status: {
      label: string;
      tone: "green" | "amber" | "neutral" | "__unknown__";
    };
    enabled: boolean;
    recipientUserId: string | null;
    days: number[];
    sendTime: string;
    viaText: boolean;
    viaEmail: boolean;
    skipIfSubmitted: boolean;
    followupTime: string | null;
  }[];
  targets: {
    projectId: string;
    project: string;
    companyId: string;
    company: string;
    leadName: string | null;
    people: {
      userId: string;
      name: string;
    }[];
  }[];
  uncovered: {
    projectId: string;
    project: string;
    companyId: string;
    company: string;
  }[];
  kinds: {
    value: string;
    label: string;
  }[];
  days: {
    value: number;
    short: string;
    label: string;
  }[];
  hours: {
    value: string;
    label: string;
  }[];
  defaults: {
    kind: string;
    days: number[];
    sendTime: string;
    viaText: boolean;
    viaEmail: boolean;
    skipIfSubmitted: boolean;
    followupTime: string | null;
  };
}
/** Removes a request the caller's company set up. */
export function deleteFieldReportRequest(input: DeleteFieldReportRequestInput): Promise<DeleteFieldReportRequestOutput> {
  const { id, ...rest } = input;
  return api.delete<DeleteFieldReportRequestOutput>(`/api/public/field-report-requests/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"sent":{"items":{"props":{"direction":{"enum":["sent","received"]},"status":{"props":{"tone":{"enum":["green","amber","neutral"]}}}}}},"received":{"items":{"props":{"direction":{"enum":["sent","received"]},"status":{"props":{"tone":{"enum":["green","amber","neutral"]}}}}}}}}) as DeleteFieldReportRequestOutput);
}

export interface DeleteInvoiceInput {
  id: string;
}
export interface DeleteInvoiceOutput {
  deleted: boolean;
}
/** Deletes the company's own draft invoice with its lines; anything already sent is voided instead. */
export function deleteInvoice(input: DeleteInvoiceInput): Promise<DeleteInvoiceOutput> {
  const { id, ...rest } = input;
  return api.delete<DeleteInvoiceOutput>(`/api/public/invoices/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface DeleteMyAccountOutput {
  deleted: boolean;
  message: string | null;
}
/** Permanently deletes the caller's own account, exactly as the website's Settings page does. */
export function deleteMyAccount(): Promise<DeleteMyAccountOutput> {
  return api.delete<DeleteMyAccountOutput>(`/api/public/account`);
}

export interface DeleteProposalInput {
  id: string;
}
export interface DeleteProposalOutput {
  id: string;
}
/** Deletes one of the caller's company's quotes. The work orders inside it are untouched. */
export function deleteProposal(input: DeleteProposalInput): Promise<DeleteProposalOutput> {
  const { id, ...rest } = input;
  return api.delete<DeleteProposalOutput>(`/api/public/proposals/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface DeleteReturnInput {
  id: string;
}
export interface DeleteReturnOutput {
  deleted: boolean;
}
/** Deletes the company's own draft return. */
export function deleteReturn(input: DeleteReturnInput): Promise<DeleteReturnOutput> {
  const { id, ...rest } = input;
  return api.delete<DeleteReturnOutput>(`/api/public/returns/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface EmailPurchaseOrderInput {
  id: string;
  recipients: string;
  message?: string;
}
export interface EmailPurchaseOrderOutput {
  message: string;
}
/** Emails the purchase order's PDF and spreadsheet links to up to five addresses, as the website's Email PO does. */
export function emailPurchaseOrder(input: EmailPurchaseOrderInput): Promise<EmailPurchaseOrderOutput> {
  const { id, ...rest } = input;
  return api.post<EmailPurchaseOrderOutput>(`/api/public/purchase-orders/${encodeURIComponent(String(id))}/email`, rest);
}

export interface ForwardOrderInput {
  id: string;
}
export interface ForwardOrderOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Sends a crew's approved order on to the General Contractor at the price the website's own freeze saves. */
export function forwardOrder(input: ForwardOrderInput): Promise<ForwardOrderOutput> {
  const { id, ...rest } = input;
  return api.post<ForwardOrderOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/forward`, rest);
}

export interface GetAccountOutput {
  profile: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    contact: string;
    timezone: string;
    jobTitle: string | null;
    hourlyRate: number | null;
    isAdmin: boolean;
  };
  choices: {
    contactMethods: {
      value: string;
      label: string;
    }[];
    timezones: {
      value: string;
      label: string;
    }[];
    jobTitles: string[];
    trades: string[];
  };
  company: {
    id: string;
    name: string;
    nameLocked: boolean;
    kind: string;
    code: string;
    street: string;
    city: string;
    state: string;
    zip: string;
    phone: string;
    needsTrade: boolean;
    trade: string | null;
    tradeCustom: string;
    licenseNumber: string;
    insuranceExpires: string | null;
    logoUrl: string | null;
    canEdit: boolean;
  } | null;
  pricing: {
    hourlyRate: number | null;
    markupPercent: number | null;
    minimumCharge: number | null;
    crewSize: number | null;
    workdayHours: number | null;
    crewInputBase: boolean | null;
  } | null;
  notifications: {
    channels: {
      key: string;
      label: string;
      detail: string | null;
      value: boolean;
      locked: boolean;
    }[];
    groups: {
      title: string;
      items: {
        key: string;
        label: string;
        detail: string | null;
        value: boolean;
        locked: boolean;
      }[];
    }[];
  };
  textSignUpUrl: string;
  deletion: {
    removed: string[];
    kept: string;
  };
}
/** The caller's profile, company details, pricing defaults and notification choices. */
export function getAccount(): Promise<GetAccountOutput> {
  return api.get<GetAccountOutput>(`/api/public/account`);
}

export interface GetCompanyTeamOutput {
  company: {
    id: string;
    name: string;
  } | null;
  canManage: boolean;
  isAdmin: boolean;
  allowJoinRequests: boolean;
  joinRequests: {
    id: string;
    name: string;
    detail: string;
  }[];
  members: {
    id: string;
    userId: string;
    name: string;
    email: string;
    jobTitle: string | null;
    role: string;
    roleLabel: string;
    mark: string | null;
    isSelf: boolean;
    seesEverything: boolean;
    scope: "org" | "assigned" | "__unknown__";
    projectsLine: string | null;
    assignedProjectIds: string[];
    permissions: {
      key: string;
      label: string;
      description: string;
      value: boolean;
    }[];
    canEdit: boolean;
    canChangeRole: boolean;
  }[];
  invites: {
    id: string;
    email: string;
    detail: string;
  }[];
  roles: {
    value: string;
    label: string;
  }[];
  jobTitles: string[];
  projects: {
    id: string;
    name: string;
    people: number;
  }[];
}
/** The caller's company: members, what each may do, invitations and join requests. */
export function getCompanyTeam(): Promise<GetCompanyTeamOutput> {
  return api.get<GetCompanyTeamOutput>(`/api/public/company-team`).then((data) => _knownEnums(data, {"props":{"members":{"items":{"props":{"scope":{"enum":["org","assigned"]}}}}}}) as GetCompanyTeamOutput);
}

export interface GetEquipmentCostDocumentInput {
  id: string;
}
export interface GetEquipmentCostDocumentOutput {
  url: string;
}
/** A one-minute link to the invoice attached to one of the caller's company's equipment costs. */
export function getEquipmentCostDocument(input: GetEquipmentCostDocumentInput): Promise<GetEquipmentCostDocumentOutput> {
  const { id, ...rest } = input;
  return api.get<GetEquipmentCostDocumentOutput>(`/api/public/equipment-costs/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetFieldReportInput {
  id: string;
}
export interface GetFieldReportOutput {
  id: string;
  projectId: string;
  projectName: string;
  date: string;
  number: string;
  crew: string;
  reviewer: string;
  status: string;
  stats: {
    value: string;
    label: string;
  }[];
  draft: {
    text: string;
    kinds: {
      key: string;
      label: string;
    }[];
    hasVoiceNote: boolean;
    transcript?: string | null;
    submitBlocker: string | null;
    catalogs?: {
      id: string;
      name: string;
    }[];
  } | null;
  canReview: boolean;
  items: {
    id: string;
    kind: string;
    kindLabel: string;
    description: string;
    status: string;
    statusLabel: string;
    meta: string | null;
    location: string | null;
    quantity: number | null;
    unit: string | null;
    product: string | null;
    holdReason: string | null;
    canDecide: boolean;
    canRemove: boolean;
    orderId: string | null;
    purchaseOrderId: string | null;
    convert?: {
      kind: string;
      label: string;
    };
    materialOrder?: {
      status: string;
      supplier: string;
    };
    receipt?: {
      canConfirm: boolean;
      unit: string;
      quantity: number | null;
      at: string | null;
      suggested: number | null;
    };
    request?: {
      kind: string;
      count: number;
      lengthFt: number | null;
      packageName: string | null;
      packageSize: number | null;
      unit: string;
      note: string | null;
    };
  }[];
  lanes: {
    key: string;
    title: string;
    description: string;
    items: {
      id: string;
      kind: string;
      kindLabel: string;
      description: string;
      status: string;
      statusLabel: string;
      meta: string | null;
      location: string | null;
      quantity: number | null;
      unit: string | null;
      product: string | null;
      holdReason: string | null;
      canDecide: boolean;
      canRemove: boolean;
      orderId: string | null;
      purchaseOrderId: string | null;
      convert?: {
        kind: string;
        label: string;
      };
      materialOrder?: {
        status: string;
        supplier: string;
      };
      receipt?: {
        canConfirm: boolean;
        unit: string;
        quantity: number | null;
        at: string | null;
        suggested: number | null;
      };
      request?: {
        kind: string;
        count: number;
        lengthFt: number | null;
        packageName: string | null;
        packageSize: number | null;
        unit: string;
        note: string | null;
      };
    }[];
  }[];
  source: {
    text: string | null;
    transcript: string | null;
    hasVoiceNote: boolean;
  } | null;
  photos: {
    id: string;
    url: string;
    caption: string | null;
    canRemove?: boolean;
  }[];
  summary: {
    released: number;
    total: number;
    note: string;
  };
  url: string;
}
/** One Field Report as the signed-in person's companies may read it: their own in full, another company's by its released items. */
export function getFieldReport(input: GetFieldReportInput): Promise<GetFieldReportOutput> {
  const { id, ...rest } = input;
  return api.get<GetFieldReportOutput>(`/api/public/field-reports/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetFieldReportRequestsOutput {
  sent: {
    id: string;
    direction: "sent" | "received" | "__unknown__";
    company: string;
    detail: string;
    projectId: string;
    project: string;
    targetCompanyId: string;
    kind: string;
    kindLabel: string;
    when: string;
    channels: string[];
    textsNotSetUp: boolean;
    status: {
      label: string;
      tone: "green" | "amber" | "neutral" | "__unknown__";
    };
    enabled: boolean;
    recipientUserId: string | null;
    days: number[];
    sendTime: string;
    viaText: boolean;
    viaEmail: boolean;
    skipIfSubmitted: boolean;
    followupTime: string | null;
  }[];
  received: {
    id: string;
    direction: "sent" | "received" | "__unknown__";
    company: string;
    detail: string;
    projectId: string;
    project: string;
    targetCompanyId: string;
    kind: string;
    kindLabel: string;
    when: string;
    channels: string[];
    textsNotSetUp: boolean;
    status: {
      label: string;
      tone: "green" | "amber" | "neutral" | "__unknown__";
    };
    enabled: boolean;
    recipientUserId: string | null;
    days: number[];
    sendTime: string;
    viaText: boolean;
    viaEmail: boolean;
    skipIfSubmitted: boolean;
    followupTime: string | null;
  }[];
  targets: {
    projectId: string;
    project: string;
    companyId: string;
    company: string;
    leadName: string | null;
    people: {
      userId: string;
      name: string;
    }[];
  }[];
  uncovered: {
    projectId: string;
    project: string;
    companyId: string;
    company: string;
  }[];
  kinds: {
    value: string;
    label: string;
  }[];
  days: {
    value: number;
    short: string;
    label: string;
  }[];
  hours: {
    value: string;
    label: string;
  }[];
  defaults: {
    kind: string;
    days: number[];
    sendTime: string;
    viaText: boolean;
    viaEmail: boolean;
    skipIfSubmitted: boolean;
    followupTime: string | null;
  };
}
/** A company's Field Report request setup: what it asks the companies it hired and what is asked of it. */
export function getFieldReportRequests(): Promise<GetFieldReportRequestsOutput> {
  return api.get<GetFieldReportRequestsOutput>(`/api/public/field-report-requests`).then((data) => _knownEnums(data, {"props":{"sent":{"items":{"props":{"direction":{"enum":["sent","received"]},"status":{"props":{"tone":{"enum":["green","amber","neutral"]}}}}}},"received":{"items":{"props":{"direction":{"enum":["sent","received"]},"status":{"props":{"tone":{"enum":["green","amber","neutral"]}}}}}}}}) as GetFieldReportRequestsOutput);
}

export interface GetFieldReportVoiceNoteInput {
  id: string;
}
export interface GetFieldReportVoiceNoteOutput {
  url: string;
}
/** A ten-minute link to listen to the report's voice note, for the reporting and reviewing companies only. */
export function getFieldReportVoiceNote(input: GetFieldReportVoiceNoteInput): Promise<GetFieldReportVoiceNoteOutput> {
  const { id, ...rest } = input;
  return api.get<GetFieldReportVoiceNoteOutput>(`/api/public/field-reports/${encodeURIComponent(String(id))}/voice-note` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetHomeInput {
  today: string;
}
export interface GetHomeOutput {
  firstName: string | null;
  company: {
    name: string;
    kind: string;
  } | null;
  counts: {
    active: number;
    setup: number;
    onHold: number;
    attention: number;
  };
  overview: {
    health: "green" | "amber" | "red" | "neutral" | "__unknown__";
    healthLabel: string;
    marginLabel: string;
    margin: number | null;
    marginPct: number | null;
    summary: string;
    ledger: {
      title: string;
      rows: {
        label: string;
        amount: number | null;
        signed: boolean;
        tone: "pos" | "neg" | "neutral" | "muted" | "__unknown__";
        emphasis: boolean;
      }[];
      footer: string;
    }[];
  } | null;
  fieldOperations: {
    needsAttention: boolean;
    reviews: number;
    reportedToday: number;
    activeProjects: number;
    missingToday: number;
    blockers: number;
    draftsToSubmit: number | null;
    rows: {
      projectId: string;
      projectName: string;
      company: string;
      status: string;
      tone: "attention" | "done" | "quiet" | "__unknown__";
      blocker: boolean;
      pulse: {
        date: string;
        status: "blocker" | "pending" | "released" | "draft" | "none" | "__unknown__";
      }[];
      action: "review" | "continue_draft" | "view_report" | "new_report" | "none" | "__unknown__";
      url: string;
      reportId?: string | null;
    }[];
  } | null;
}
/** The Home dashboard for the signed-in person's company: counts, portfolio health and Field Operations. */
export function getHome(input: GetHomeInput): Promise<GetHomeOutput> {
  return api.get<GetHomeOutput>(`/api/public/home` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"overview":{"anyOf":{"object":{"props":{"health":{"enum":["green","amber","red","neutral"]},"ledger":{"items":{"props":{"rows":{"items":{"props":{"tone":{"enum":["pos","neg","neutral","muted"]}}}}}}}}}}},"fieldOperations":{"anyOf":{"object":{"props":{"rows":{"items":{"props":{"tone":{"enum":["attention","done","quiet"]},"pulse":{"items":{"props":{"status":{"enum":["blocker","pending","released","draft","none"]}}}},"action":{"enum":["review","continue_draft","view_report","new_report","none"]}}}}}}}}}}) as GetHomeOutput);
}

export interface GetInvitationInput {
  projectId: string;
}
export interface GetInvitationOutput {
  projectId: string;
  projectName: string;
  address: string | null;
  invitedBy: string | null;
  role: string;
  company: string | null;
  invitedAt: string | null;
  status: string;
  canDecide: boolean;
  note: string | null;
}
/** The invitation for the signed-in person's company to join a project. */
export function getInvitation(input: GetInvitationInput): Promise<GetInvitationOutput> {
  const { projectId, ...rest } = input;
  return api.get<GetInvitationOutput>(`/api/public/invitations/${encodeURIComponent(String(projectId))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetInvoiceInput {
  id: string;
}
export interface GetInvoiceOutput {
  id: string;
  number: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  toCompany: string | null;
  sentByMe: boolean;
  receivedByMe: boolean;
  total: number;
  subtotal: number | null;
  retainage: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  submittedAt: string | null;
  approvedAt?: string | null;
  notes: string | null;
  rejectionReason: string | null;
  voidReason: string | null;
  paymentSent: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  paymentReceived: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  lines: {
    id: string;
    description: string;
    amount: number;
    note: string | null;
    rejectionReason: string | null;
  }[];
  history: {
    id: string;
    label: string;
    at: string | null;
    company: string | null;
    payment: {
      date: string | null;
      method: string | null;
      reference: string | null;
      note: string | null;
    };
    reason: string | null;
  }[];
  documentUrl: string | null;
  actions: {
    canApprove: boolean;
    canReject: boolean;
    canRecordSent: boolean;
    canConfirmReceived: boolean;
    canRemoveSent: boolean;
    canRemoveReceived: boolean;
    canRejectLines?: boolean;
    canSubmit?: boolean;
    canEdit?: boolean;
    canDelete?: boolean;
    canRevise?: boolean;
    canVoid?: boolean;
    canEditSchedule?: boolean;
    canReviseSchedule?: boolean;
  };
  url: string;
}
/** One invoice the signed-in person may see, with its lines, payment history and what they may do with it. */
export function getInvoice(input: GetInvoiceInput): Promise<GetInvoiceOutput> {
  const { id, ...rest } = input;
  return api.get<GetInvoiceOutput>(`/api/public/invoices/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetInvoiceBuilderInput {
  id: string;
  edit?: string;
}
export interface GetInvoiceBuilderOutput {
  projectId: string;
  projectName: string;
  orderWord: string;
  blocker: string | null;
  orders: {
    id: string;
    title: string;
    number: string | null;
    reason: string | null;
    location: string | null;
    pricing: string;
    progress: string;
    balance: string | null;
    completedItems: boolean;
    method: "items" | "percent" | "entries" | "__unknown__";
    items: {
      id: string;
      name: string;
      value: number;
      billed: number;
      left: number;
      maxPct: number;
    }[];
    extrasKey: string | null;
    percent: {
      value: number;
      billed: number;
      maxPct: number;
      startPct: number;
    } | null;
  }[];
  contracts: {
    id: string;
    label: string;
  }[];
  contractNote: string | null;
  start: {
    /**
     * @maxItems 200
     */
    orderIds: string[];
    /**
     * @maxItems 4000
     */
    selectedItems: string[];
    itemPct: {
      [k: string]: number | undefined;
    };
    itemNote: {
      [k: string]: string | undefined;
    };
    percentById: {
      [k: string]: number | undefined;
    };
    workNoteById: {
      [k: string]: string | undefined;
    };
    mode: "per_co" | "aggregate" | "__unknown__";
    retainagePercent: number;
    contractId: string;
    periodStart: string | null;
    periodEnd: string | null;
  };
  edit: {
    id: string;
    number: string;
  } | null;
}
/** The orders the signed-in person's company may bill on a project, how each is billed, and the agreements to bill on; with edit, the draft being rebuilt. */
export function getInvoiceBuilder(input: GetInvoiceBuilderInput): Promise<GetInvoiceBuilderOutput> {
  const { id, ...rest } = input;
  return api.get<GetInvoiceBuilderOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/invoice-builder` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"orders":{"items":{"props":{"method":{"enum":["items","percent","entries"]}}}},"start":{"props":{"mode":{"enum":["per_co","aggregate"]}}}}}) as GetInvoiceBuilderOutput);
}

export interface GetMeOutput {
  fullName: string | null;
  email: string;
  companies: {
    id: string;
    name: string;
    kind: string;
    isAdmin: boolean;
  }[];
  links?: {
    reports: string;
    reminders: string;
    team: string;
    partners: string;
  };
}
export function getMe(): Promise<GetMeOutput> {
  return api.get<GetMeOutput>(`/api/public/me`);
}

export interface GetOrderInput {
  id: string;
}
export interface GetOrderOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** One change order or work order the signed-in person may see, with what they may do with it. */
export function getOrder(input: GetOrderInput): Promise<GetOrderOutput> {
  const { id, ...rest } = input;
  return api.get<GetOrderOutput>(`/api/public/orders/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetOrderBuilderInput {
  id: string;
}
export interface GetOrderBuilderOutput {
  project: {
    id: string;
    name: string;
  };
  document: string;
  abbrev: string;
  canCreate: boolean;
  blocked: string | null;
  company: string;
  role: "general_contractor" | "subcontractor" | "crew" | "__unknown__";
  names: {
    generalContractor: string;
    subcontractor: string;
    crew: string;
  };
  locations: {
    id: string;
    label: string;
    detail: string;
    systems: string[];
  }[];
  groups: {
    label: string;
    systems: {
      id: string;
      label: string;
      trade: string;
      scopes: {
        id: string;
        label: string;
        detail: string;
      }[];
      situations: {
        id: string;
        name: string;
        fixes: {
          id: string;
          text: string;
        }[];
      }[];
    }[];
  }[];
  causeGroups: {
    label: string;
    note: string;
    causes: {
      id: string;
      label: string;
      detail: string;
      common: boolean;
      document: string;
      billable: string;
    }[];
  }[];
  pricing: {
    type: string;
    tag: string;
    name: string;
    detail: string;
  }[];
  fixedNote: {
    title: string;
    detail: string;
  };
  recipients: {
    id: string;
    name: string;
  }[];
  chooseRecipient: boolean;
  recipientId: string | null;
  canRequestCrew: boolean;
  crews: {
    id: string;
    name: string;
  }[];
  rfis: {
    id: string;
    label: string;
  }[];
  describe: {
    documents: {
      value: string;
      name: string;
      detail: string;
      suggested: boolean;
    }[];
    askProviders: boolean;
    providedBy: string;
    examples: string[];
  };
  url: string;
}
/** Everything the phone's two ways of starting an order are drawn from: places, building parts, work, causes, pricing and who it goes to. */
export function getOrderBuilder(input: GetOrderBuilderInput): Promise<GetOrderBuilderOutput> {
  const { id, ...rest } = input;
  return api.get<GetOrderBuilderOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/order-builder` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"role":{"enum":["general_contractor","subcontractor","crew"]}}}) as GetOrderBuilderOutput);
}

export interface GetOrderDraftInput {
  id: string;
}
export interface GetOrderDraftOutput {
  id: string;
  projectId: string;
  status: string;
  title: string;
  lines: {
    index: number;
    title: string;
    details: string;
    location: string | null;
    amount: string | null;
  }[];
  orderId: string | null;
}
/** A described change the person started: still being read, ready with its scope items, failed, or already used. */
export function getOrderDraft(input: GetOrderDraftInput): Promise<GetOrderDraftOutput> {
  const { id, ...rest } = input;
  return api.get<GetOrderDraftOutput>(`/api/public/order-drafts/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetPartnersOutput {
  companies: {
    label: string;
    rows: {
      key: string;
      name: string;
      tag: string | null;
      detail: string | null;
      last: string | null;
      projects: string;
      search: string;
    }[];
  }[];
  people: {
    label: string;
    rows: {
      key: string;
      name: string;
      tag: string | null;
      detail: string | null;
      last: string | null;
      projects: string;
      search: string;
    }[];
  }[];
}
/** Companies and people the caller's company has worked with on projects. */
export function getPartners(): Promise<GetPartnersOutput> {
  return api.get<GetPartnersOutput>(`/api/public/partners`);
}

export interface GetProjectInput {
  id: string;
}
export interface GetProjectOutput {
  id: string;
  name: string;
  place: string | null;
  status: string;
  kind: string | null;
  role: string | null;
  updatedAt: string | null;
  url: string;
  money?: {
    health: "green" | "amber" | "red" | "neutral" | "__unknown__";
    healthLabel: string;
    progressPct: number | null;
    contractLabel: string;
    contract: number;
    margin: number | null;
    marginPct: number | null;
    costLabel: string | null;
    costs: number | null;
    unbilled: number;
  } | null;
  nextAction?: {
    label: string;
    tone: "urgent" | "normal" | "neutral" | "__unknown__";
    opens: "order" | "invoice" | "project" | "__unknown__";
    id: string;
  } | null;
  street: string | null;
  companies: {
    id: string;
    name: string;
    role: string | null;
    isMine: boolean;
  }[];
}
/** One project the signed-in person may see, with the companies that have joined it. */
export function getProject(input: GetProjectInput): Promise<GetProjectOutput> {
  const { id, ...rest } = input;
  return api.get<GetProjectOutput>(`/api/public/projects/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"money":{"anyOf":{"object":{"props":{"health":{"enum":["green","amber","red","neutral"]}}}}},"nextAction":{"anyOf":{"object":{"props":{"tone":{"enum":["urgent","normal","neutral"]},"opens":{"enum":["order","invoice","project"]}}}}}}}) as GetProjectOutput);
}

export interface GetProjectEquipmentInput {
  id: string;
  today: string;
}
export interface GetProjectEquipmentOutput {
  project: {
    id: string;
    name: string;
  };
  canAdd: boolean;
  total: number;
  summary: string;
  onRent: number;
  note: string;
  avoid: string;
  entries: {
    id: string;
    description: string;
    details: string;
    rental: string;
    onRent: boolean;
    amount: number;
    hasDocument: boolean;
  }[];
  url: string;
}
/** The equipment costs the caller's company logged on a project; no other company sees them. */
export function getProjectEquipment(input: GetProjectEquipmentInput): Promise<GetProjectEquipmentOutput> {
  const { id, ...rest } = input;
  return api.get<GetProjectEquipmentOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/equipment` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetProjectInfoInput {
  id: string;
}
export interface GetProjectInfoOutput {
  project: {
    id: string;
    name: string;
  };
  location: string;
  tags: {
    label: string;
    isStatus: boolean;
  }[];
  stats: {
    label: string;
    value: string;
    mono: boolean;
  }[];
  subtitle: string;
  cards: {
    title: string;
    count: string;
    rows: {
      label: string;
      value: string;
    }[];
    missing: string[];
    chips: {
      label: string;
      on: boolean;
    }[];
    empty: string | null;
    note: string | null;
  }[];
  url: string;
}
/** Project Info as the website's card reads it: details, building, the caller's own agreements, scope answers and team. */
export function getProjectInfo(input: GetProjectInfoInput): Promise<GetProjectInfoOutput> {
  const { id, ...rest } = input;
  return api.get<GetProjectInfoOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/info` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetProjectOverviewInput {
  id: string;
  today: string;
}
export interface GetProjectOverviewOutput {
  project: {
    id: string;
    name: string;
    address: string | null;
    status: string;
    kind: string | null;
    headerHealth: "healthy" | "watch" | "at_risk" | "__unknown__" | null;
    workOrders: boolean;
    url: string;
  };
  viewer: {
    kind: string;
    company: string | null;
  };
  notice: string | null;
  hero: {
    health: "green" | "amber" | "red" | "neutral" | "__unknown__";
    healthLabel: string;
    margin: number | null;
    marginPct: number | null;
    summary: string;
    field: string | null;
    stats: {
      label: string;
      value: string;
      tone: "pos" | "neg" | "neutral" | "__unknown__";
    }[];
    billing?: {
      billed: number;
      contract: number;
      pct: number;
      unbilled: number;
      owed: number;
    } | null;
  } | null;
  attention: {
    key: string;
    tone: "green" | "amber" | "red" | "neutral" | "__unknown__";
    title: string;
    detail: string;
    value: string;
    pill: string;
    opens: "invoices" | "website" | "__unknown__";
    screen?: string | null;
    url: string;
    reportId?: string | null;
  }[];
  field: {
    needsAttention: boolean;
    updates: number;
    hours: number | null;
    blockers: number;
    materials: number;
    row: {
      projectId: string;
      projectName: string;
      company: string;
      status: string;
      tone: "attention" | "done" | "quiet" | "__unknown__";
      blocker: boolean;
      pulse: {
        date: string;
        status: "blocker" | "pending" | "released" | "draft" | "none" | "__unknown__";
      }[];
      action: "review" | "continue_draft" | "view_report" | "new_report" | "none" | "__unknown__";
      url: string;
      reportId?: string | null;
    };
  } | null;
  cards: {
    key: string;
    label: string;
    headline: string;
    formula: string;
    basis: string;
    pills: {
      tone: "green" | "amber" | "red" | "neutral" | "__unknown__";
      text: string;
    }[];
    rows: {
      label: string;
      value: string;
      note: string | null;
      excluded: boolean;
      emphasis: boolean;
    }[];
    footnote: string | null;
  }[];
  menu: {
    title: string | null;
    items: {
      key: string;
      label: string;
      badge: number;
      opens: "overview" | "invoices" | "website" | "__unknown__";
      screen?: string | null;
      url: string;
    }[];
  }[];
  companies: {
    id: string;
    name: string;
    role: string | null;
    isMine: boolean;
  }[];
  more: {
    key: string;
    title: string;
    value: string;
    detail: string;
  }[];
}
/** One project's Overview for the signed-in person's company: health, what needs attention, Field Operations, the money cards and the project menu. */
export function getProjectOverview(input: GetProjectOverviewInput): Promise<GetProjectOverviewOutput> {
  const { id, ...rest } = input;
  return api.get<GetProjectOverviewOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/overview` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"project":{"props":{"headerHealth":{"anyOf":{"string":{"enum":["healthy","watch","at_risk"]}}}}},"hero":{"anyOf":{"object":{"props":{"health":{"enum":["green","amber","red","neutral"]},"stats":{"items":{"props":{"tone":{"enum":["pos","neg","neutral"]}}}}}}}},"attention":{"items":{"props":{"tone":{"enum":["green","amber","red","neutral"]},"opens":{"enum":["invoices","website"]}}}},"field":{"anyOf":{"object":{"props":{"row":{"props":{"tone":{"enum":["attention","done","quiet"]},"pulse":{"items":{"props":{"status":{"enum":["blocker","pending","released","draft","none"]}}}},"action":{"enum":["review","continue_draft","view_report","new_report","none"]}}}}}}},"cards":{"items":{"props":{"pills":{"items":{"props":{"tone":{"enum":["green","amber","red","neutral"]}}}}}}},"menu":{"items":{"props":{"items":{"items":{"props":{"opens":{"enum":["overview","invoices","website"]}}}}}}}}}) as GetProjectOverviewOutput);
}

export interface GetProjectOwnerMoneyInput {
  id: string;
}
export interface GetProjectOwnerMoneyOutput {
  project: {
    id: string;
    name: string;
  };
  price: number | null;
  priceNote: string;
  billed: number;
  collected: number;
  billings: {
    id: string;
    number: string | null;
    billed: number;
    collected: number;
    billedAt: string;
    collectedAt: string | null;
    notes: string | null;
    fullyCollected: boolean;
  }[];
  url: string;
}
/** A General Contractor's owner price and what it billed and collected from the owner; refused for any other company. */
export function getProjectOwnerMoney(input: GetProjectOwnerMoneyInput): Promise<GetProjectOwnerMoneyOutput> {
  const { id, ...rest } = input;
  return api.get<GetProjectOwnerMoneyOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/owner` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetProjectScheduleInput {
  id: string;
}
export interface GetProjectScheduleOutput {
  project: {
    id: string;
    name: string;
  };
  sections: {
    title: string;
    schedules: {
      id: string;
      name: string;
      kind: string;
      summary: string;
      extra: string | null;
      billedSummary: string | null;
      billedPct: number;
      marks: {
        label: string;
        tone: "green" | "amber" | "red" | "neutral" | "__unknown__";
      }[];
      notice: string | null;
      lines: {
        id: string;
        name: string;
        tag: string | null;
        pct: number;
        value: number;
        billedLabel: string;
        overbilled: boolean;
        billedPct: number;
        remaining: number;
      }[];
      total: string | null;
      billed: string | null;
    }[];
  }[];
  empty: {
    title: string;
    detail: string;
  } | null;
  missing: {
    id: string;
    label: string;
  }[];
  orderSchedules: {
    id: string;
    name: string;
    orderId: string;
    total: number;
    billed: number;
    pctBilled: number;
    fullyBilled: boolean;
    lines: {
      id: string;
      name: string;
      pct: number;
      value: number;
      billed: number;
      remaining: number;
    }[];
  }[];
  ordersTotal: number;
  ordersBilled: number;
  newInvoice: {
    label: string;
    blocker: string | null;
  } | null;
  url: string;
}
/** A project's Schedule of Values for each agreement the signed-in person's company is a party to, with what is billed on every line, and the schedules of approved change orders. */
export function getProjectSchedule(input: GetProjectScheduleInput): Promise<GetProjectScheduleOutput> {
  const { id, ...rest } = input;
  return api.get<GetProjectScheduleOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/sov` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"sections":{"items":{"props":{"schedules":{"items":{"props":{"marks":{"items":{"props":{"tone":{"enum":["green","amber","red","neutral"]}}}}}}}}}}}}) as GetProjectScheduleOutput);
}

export interface GetProjectTeamInput {
  id: string;
}
export interface GetProjectTeamOutput {
  project: {
    id: string;
    name: string;
  };
  subtitle: string;
  members: {
    id: string;
    role: string;
    name: string;
    invited: boolean;
    carriesMaterials: boolean;
    canResend: boolean;
  }[];
  materials: string | null;
  supplier: string | null;
  url: string;
}
/** The companies invited to or on a project, who provides materials and the designated supplier. */
export function getProjectTeam(input: GetProjectTeamInput): Promise<GetProjectTeamOutput> {
  const { id, ...rest } = input;
  return api.get<GetProjectTeamOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/team` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetProposalFormInput {
  id: string;
  proposalId?: string;
}
export interface GetProposalFormOutput {
  project: {
    id: string;
    name: string;
  };
  number: string | null;
  issuer: {
    name: string;
    address: string;
    phone: string | null;
  };
  recipients: {
    id: string;
    name: string;
    address: string;
    phone: string | null;
  }[];
  ownerNote: string | null;
  orders: {
    id: string;
    number: string;
    title: string;
    location: string | null;
    description: string | null;
    scope: string[];
    amount: number;
    materials: boolean;
    equipment: boolean;
    inQuote: string | null;
  }[];
  scopeOptions: {
    value: string;
    label: string;
  }[];
  standardTerms: string;
  values: {
    orderIds: string[];
    title: string;
    intro: string;
    validityDays: number;
    paymentTerms: string;
    markupPercent: number;
    taxPercent: number;
    recipientId?: string;
    clientName: string;
    clientCompany: string;
    clientEmail: string;
    clientPhone: string;
    clientAddress: string;
    siteAddress: string;
    scopeNotes: string;
    exclusions: string;
    termsText: string;
    depositNote: string;
    scopeType: "labor_only" | "labor_materials" | "labor_materials_equipment" | "__unknown__";
    showNumbers: boolean;
    /**
     * @maxItems 20
     */
    milestones: {
      label: string;
      due?: string;
      basis: "percent" | "amount" | "__unknown__";
      percent: number;
      amount: number;
    }[];
  };
  blocked: string | null;
}
/** Everything the quote builder shows: who the quote is from and to, the work orders it can bundle with the company's price for each, and the saved quote when one is being edited. */
export function getProposalForm(input: GetProposalFormInput): Promise<GetProposalFormOutput> {
  const { id, ...rest } = input;
  return api.get<GetProposalFormOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/proposal-form` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"values":{"props":{"scopeType":{"enum":["labor_only","labor_materials","labor_materials_equipment"]},"milestones":{"items":{"props":{"basis":{"enum":["percent","amount"]}}}}}}}}) as GetProposalFormOutput);
}

export interface GetProposalPdfInput {
  id: string;
}
export interface GetProposalPdfOutput {
  fileName: string;
  base64: string;
}
/** The quote's PDF from the website's own generator, as base64 for the phone to open or share. */
export function getProposalPdf(input: GetProposalPdfInput): Promise<GetProposalPdfOutput> {
  const { id, ...rest } = input;
  return api.post<GetProposalPdfOutput>(`/api/public/proposals/${encodeURIComponent(String(id))}/pdf`, rest);
}

export interface GetPurchaseOrderInput {
  id: string;
}
export interface GetPurchaseOrderOutput {
  id: string;
  projectId: string | null;
  projectName: string | null;
  url: string;
  number: string;
  name: string;
  status: string;
  lifecycle: string;
  stages: {
    label: string;
    state: string;
    at: string | null;
  }[];
  supplier: string | null;
  supplierRaised: boolean;
  createdAt: string;
  scheduledFor: string | null;
  deliveredAt: string | null;
  notes: string | null;
  priceHidden: boolean;
  lines: {
    id: string;
    number: number;
    sku: string | null;
    description: string;
    detail: string | null;
    note: string | null;
    quantity: number;
    unit: string;
    unitPrice: number | null;
    total: number | null;
    unavailable: boolean;
    supplierNote: string | null;
    leadDays: number | null;
    change: string | null;
  }[];
  removed: {
    id: string;
    sku: string | null;
    description: string;
    quantity: number;
    unit: string;
  }[];
  totals: {
    subtotal: number;
    taxPercent: number;
    tax: number;
    total: number;
  } | null;
  timeline: {
    label: string;
    at: string | null;
  }[];
  actions: {
    key: string;
    label: string;
    blocked: string | null;
    style: string;
    confirm: {
      title: string;
      body: string;
      label: string;
    } | null;
    needs: string | null;
  }[];
  waiting: string | null;
  pricing: {
    taxPercent: number;
  } | null;
  canEdit?: boolean;
  extras?: {
    emailTo: string | null;
    invoice: {
      label: string;
    } | null;
  };
}
/** One purchase order as the signed-in person's company sees it on the website, with the actions it may take. */
export function getPurchaseOrder(input: GetPurchaseOrderInput): Promise<GetPurchaseOrderOutput> {
  const { id, ...rest } = input;
  return api.get<GetPurchaseOrderOutput>(`/api/public/purchase-orders/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetPurchaseOrderBuilderInput {
  id: string;
}
export interface GetPurchaseOrderBuilderOutput {
  project: {
    id: string;
    name: string;
    address: string | null;
  };
  canCreate: boolean;
  blocked: string | null;
  suppliers: {
    id: string;
    name: string;
    note: string | null;
    hasEstimate: boolean;
    taxPercent: number;
  }[];
  priceHidden: boolean;
  saveLabel: string;
  sendLabel: string | null;
  editing: {
    id: string;
    number: string;
    draft: {
      supplierId: string;
      deliveryDay?: string;
      notes?: string;
      taxPercent?: number;
      pack?: {
        estimateId: string;
        name: string;
      };
      packModified?: boolean;
      /**
       * @maxItems 500
       */
      lines: {
        key: string;
        catalogItemId?: string;
        estimateItemId?: string;
        lineId?: string;
        byPackage?: boolean;
        count: number;
        lengthFt?: number;
        note?: string;
      }[];
    };
  } | null;
}
/** What the purchase order builder opens with on a project: suppliers, whether prices show, and the save buttons. */
export function getPurchaseOrderBuilder(input: GetPurchaseOrderBuilderInput): Promise<GetPurchaseOrderBuilderOutput> {
  const { id, ...rest } = input;
  return api.get<GetPurchaseOrderBuilderOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/purchase-order-builder` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetPurchaseOrderEditInput {
  id: string;
}
export interface GetPurchaseOrderEditOutput {
  project: {
    id: string;
    name: string;
    address: string | null;
  };
  canCreate: boolean;
  blocked: string | null;
  suppliers: {
    id: string;
    name: string;
    note: string | null;
    hasEstimate: boolean;
    taxPercent: number;
  }[];
  priceHidden: boolean;
  saveLabel: string;
  sendLabel: string | null;
  editing: {
    id: string;
    number: string;
    draft: {
      supplierId: string;
      deliveryDay?: string;
      notes?: string;
      taxPercent?: number;
      pack?: {
        estimateId: string;
        name: string;
      };
      packModified?: boolean;
      /**
       * @maxItems 500
       */
      lines: {
        key: string;
        catalogItemId?: string;
        estimateItemId?: string;
        lineId?: string;
        byPackage?: boolean;
        count: number;
        lengthFt?: number;
        note?: string;
      }[];
    };
  } | null;
}
/** A draft purchase order as the builder opens it for editing. */
export function getPurchaseOrderEdit(input: GetPurchaseOrderEditInput): Promise<GetPurchaseOrderEditOutput> {
  const { id, ...rest } = input;
  return api.get<GetPurchaseOrderEditOutput>(`/api/public/purchase-orders/${encodeURIComponent(String(id))}/edit` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetPurchaseOrderInvoiceFormInput {
  id: string;
}
export interface GetPurchaseOrderInvoiceFormOutput {
  kind: string;
  title: string;
  intro: string;
  poNumber: string;
  projectId: string;
  lines: {
    id: string;
    description: string;
    quantity: number;
    total: number;
  }[];
  subtotalLabel: string;
  subtotal: number;
  tax: {
    percent: number;
    amount: number;
  } | null;
  contracts: {
    id: string;
    label: string;
    retainagePercent: number;
    suggestedNumber: string;
  }[];
  blocked: string | null;
  period: {
    start: string;
    end: string;
  };
}
/** What the website's invoice dialog for a purchase order shows: its lines, totals, agreements and suggested numbers. */
export function getPurchaseOrderInvoiceForm(input: GetPurchaseOrderInvoiceFormInput): Promise<GetPurchaseOrderInvoiceFormOutput> {
  const { id, ...rest } = input;
  return api.get<GetPurchaseOrderInvoiceFormOutput>(`/api/public/purchase-orders/${encodeURIComponent(String(id))}/invoice` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetPurchaseOrderPacksInput {
  id: string;
  supplierId: string;
}
export interface GetPurchaseOrderPacksOutput {
  estimate: {
    id: string;
    name: string;
  } | null;
  packs: {
    name: string;
    matched: boolean;
    ordered: boolean;
    items: {
      id: string;
      description: string;
      quantity: number;
      unit: string;
      inCatalog: boolean;
    }[];
  }[];
}
/** The packs of a supplier's approved estimate on a project, and which were already ordered. */
export function getPurchaseOrderPacks(input: GetPurchaseOrderPacksInput): Promise<GetPurchaseOrderPacksOutput> {
  const { id, ...rest } = input;
  return api.get<GetPurchaseOrderPacksOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/purchase-order-packs` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetPurchaseOrderPdfInput {
  id: string;
}
export interface GetPurchaseOrderPdfOutput {
  fileName: string;
  base64: string;
}
/** The purchase order as a PDF, without prices for a company that may not see them, as base64 for the phone to open or share. */
export function getPurchaseOrderPdf(input: GetPurchaseOrderPdfInput): Promise<GetPurchaseOrderPdfOutput> {
  const { id, ...rest } = input;
  return api.post<GetPurchaseOrderPdfOutput>(`/api/public/purchase-orders/${encodeURIComponent(String(id))}/pdf`, rest);
}

export interface GetReportInput {
  start: string;
  end: string;
  projectId?: string;
}
export interface GetReportOutput {
  company: string;
  eyebrow: string;
  projectName: string | null;
  access: {
    title: string;
    text: string;
  } | null;
  pendingSwitch: {
    label: string;
    detail: string;
  };
  breakdownNote: string;
  emptyText: string | null;
  howToRead: string[];
  views: {
    billed: {
      kpis: {
        key: string;
        label: string;
        value: string;
        subtitle: string;
        note: string | null;
        intro: string;
        explainer: string | null;
        column: string;
        rows: {
          projectId: string;
          name: string;
          value: string;
          negative: boolean;
          detail: string | null;
          note: string | null;
          action: string | null;
        }[];
        total: string;
        unknownNote: string | null;
      }[];
      strip: {
        label: string;
        value: string;
      }[];
      chart: {
        title: string;
        incomeLabel: string;
        costsLabel: string;
        max: number;
        months: {
          month: string;
          tick: string;
          name: string;
          income: number;
          costs: number;
          incomeText: string;
          costsText: string;
        }[];
      } | null;
      projects: {
        id: string;
        name: string;
        summary: {
          key: string;
          label: string;
          value: string;
          emphasis: boolean;
          note: string | null;
        }[];
        gapAction: string | null;
        mismatch: {
          title: string;
          text: string;
          rows: {
            label: string;
            value: string;
          }[];
          footnote: string;
        } | null;
        details: {
          baselineNote: string | null;
          comparisons: {
            key: string;
            title: string;
            note: string | null;
            rows: {
              label: string;
              value: string;
            }[];
          }[];
          agreement: {
            label: string;
            value: string;
          }[];
          footnote: string;
        };
        finishing: {
          calculated: {
            status: string;
            lines: {
              label: string;
              value: string;
            }[];
            total: string;
            note: string;
          } | null;
          missingNote: string | null;
          savedNote: string | null;
          entryNote: string;
          saved: {
            cost: string;
            pendingCost: string;
          } | null;
          removeLabel: string | null;
        };
      }[];
    };
    billedPending: {
      kpis: {
        key: string;
        label: string;
        value: string;
        subtitle: string;
        note: string | null;
        intro: string;
        explainer: string | null;
        column: string;
        rows: {
          projectId: string;
          name: string;
          value: string;
          negative: boolean;
          detail: string | null;
          note: string | null;
          action: string | null;
        }[];
        total: string;
        unknownNote: string | null;
      }[];
      strip: {
        label: string;
        value: string;
      }[];
      chart: {
        title: string;
        incomeLabel: string;
        costsLabel: string;
        max: number;
        months: {
          month: string;
          tick: string;
          name: string;
          income: number;
          costs: number;
          incomeText: string;
          costsText: string;
        }[];
      } | null;
      projects: {
        id: string;
        name: string;
        summary: {
          key: string;
          label: string;
          value: string;
          emphasis: boolean;
          note: string | null;
        }[];
        gapAction: string | null;
        mismatch: {
          title: string;
          text: string;
          rows: {
            label: string;
            value: string;
          }[];
          footnote: string;
        } | null;
        details: {
          baselineNote: string | null;
          comparisons: {
            key: string;
            title: string;
            note: string | null;
            rows: {
              label: string;
              value: string;
            }[];
          }[];
          agreement: {
            label: string;
            value: string;
          }[];
          footnote: string;
        };
        finishing: {
          calculated: {
            status: string;
            lines: {
              label: string;
              value: string;
            }[];
            total: string;
            note: string;
          } | null;
          missingNote: string | null;
          savedNote: string | null;
          entryNote: string;
          saved: {
            cost: string;
            pendingCost: string;
          } | null;
          removeLabel: string | null;
        };
      }[];
    };
    cash: {
      kpis: {
        key: string;
        label: string;
        value: string;
        subtitle: string;
        note: string | null;
        intro: string;
        explainer: string | null;
        column: string;
        rows: {
          projectId: string;
          name: string;
          value: string;
          negative: boolean;
          detail: string | null;
          note: string | null;
          action: string | null;
        }[];
        total: string;
        unknownNote: string | null;
      }[];
      strip: {
        label: string;
        value: string;
      }[];
      chart: {
        title: string;
        incomeLabel: string;
        costsLabel: string;
        max: number;
        months: {
          month: string;
          tick: string;
          name: string;
          income: number;
          costs: number;
          incomeText: string;
          costsText: string;
        }[];
      } | null;
      projects: {
        id: string;
        name: string;
        summary: {
          key: string;
          label: string;
          value: string;
          emphasis: boolean;
          note: string | null;
        }[];
        gapAction: string | null;
        mismatch: {
          title: string;
          text: string;
          rows: {
            label: string;
            value: string;
          }[];
          footnote: string;
        } | null;
        details: {
          baselineNote: string | null;
          comparisons: {
            key: string;
            title: string;
            note: string | null;
            rows: {
              label: string;
              value: string;
            }[];
          }[];
          agreement: {
            label: string;
            value: string;
          }[];
          footnote: string;
        };
        finishing: {
          calculated: {
            status: string;
            lines: {
              label: string;
              value: string;
            }[];
            total: string;
            note: string;
          } | null;
          missingNote: string | null;
          savedNote: string | null;
          entryNote: string;
          saved: {
            cost: string;
            pendingCost: string;
          } | null;
          removeLabel: string | null;
        };
      }[];
    };
    cashPending: {
      kpis: {
        key: string;
        label: string;
        value: string;
        subtitle: string;
        note: string | null;
        intro: string;
        explainer: string | null;
        column: string;
        rows: {
          projectId: string;
          name: string;
          value: string;
          negative: boolean;
          detail: string | null;
          note: string | null;
          action: string | null;
        }[];
        total: string;
        unknownNote: string | null;
      }[];
      strip: {
        label: string;
        value: string;
      }[];
      chart: {
        title: string;
        incomeLabel: string;
        costsLabel: string;
        max: number;
        months: {
          month: string;
          tick: string;
          name: string;
          income: number;
          costs: number;
          incomeText: string;
          costsText: string;
        }[];
      } | null;
      projects: {
        id: string;
        name: string;
        summary: {
          key: string;
          label: string;
          value: string;
          emphasis: boolean;
          note: string | null;
        }[];
        gapAction: string | null;
        mismatch: {
          title: string;
          text: string;
          rows: {
            label: string;
            value: string;
          }[];
          footnote: string;
        } | null;
        details: {
          baselineNote: string | null;
          comparisons: {
            key: string;
            title: string;
            note: string | null;
            rows: {
              label: string;
              value: string;
            }[];
          }[];
          agreement: {
            label: string;
            value: string;
          }[];
          footnote: string;
        };
        finishing: {
          calculated: {
            status: string;
            lines: {
              label: string;
              value: string;
            }[];
            total: string;
            note: string;
          } | null;
          missingNote: string | null;
          savedNote: string | null;
          entryNote: string;
          saved: {
            cost: string;
            pendingCost: string;
          } | null;
          removeLabel: string | null;
        };
      }[];
    };
  } | null;
}
/** The yearly report for the signed-in person's company, or for one of its projects, on both the billed and the cash basis, with and without pending orders in the forecast. */
export function getReport(input: GetReportInput): Promise<GetReportOutput> {
  return api.get<GetReportOutput>(`/api/public/reports` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetReturnInput {
  id: string;
}
export interface GetReturnOutput {
  id: string;
  number: string;
  status: string;
  statusLabel: string;
  tone: "green" | "amber" | "red" | "neutral" | "__unknown__";
  reasonLine: string;
  itemCount: number;
  pickupDate: string | null;
  urgency: string | null;
  credit: string | null;
  projectId: string;
  projectName: string;
  headerLine: string;
  supplierName: string | null;
  createdByName: string | null;
  logistics: {
    label: string;
    value: string;
  }[];
  items: {
    id: string;
    description: string;
    reason: string | null;
    qty: number;
    qtyOf: number | null;
    uom: string;
    condition: string;
    conditionNotes: string | null;
    returnable: string;
    returnableTone: "green" | "amber" | "red" | "neutral" | "__unknown__";
    nonreturnableReason: string | null;
    originalPrice: string | null;
    unitCredit: string | null;
    lineTotal: string | null;
  }[];
  money: {
    subtotal: string;
    restockingLabel: string;
    restocking: string;
    net: string;
    pending: boolean;
  } | null;
  actions: {
    canSubmit: boolean;
    canDelete: boolean;
    canRemind: boolean;
    canBeginReview: boolean;
    canReview: boolean;
    canSchedule: boolean;
    canMarkPickedUp: boolean;
    canPrice: boolean;
    canClose: boolean;
  };
  review:
    | {
        id: string;
        description: string;
        detail: string;
        requested: number;
        uom: string;
        flag: string;
        reason: string;
        acceptedQty: number;
        unitCredit: number;
      }[]
    | null;
  pricing:
    | {
        id: string;
        description: string;
        qty: number;
        unitPrice: number;
      }[]
    | null;
  url: string;
}
/** One return as the signed-in person's company sees it, with its items, credit and what it may do next. */
export function getReturn(input: GetReturnInput): Promise<GetReturnOutput> {
  const { id, ...rest } = input;
  return api.get<GetReturnOutput>(`/api/public/returns/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"tone":{"enum":["green","amber","red","neutral"]},"items":{"items":{"props":{"returnableTone":{"enum":["green","amber","red","neutral"]}}}}}}) as GetReturnOutput);
}

export interface GetReturnBuilderInput {
  id: string;
  supplierId?: string;
}
export interface GetReturnBuilderOutput {
  project: {
    id: string;
    name: string;
  };
  blocked: string | null;
  suppliers: {
    id: string;
    name: string;
  }[];
  supplierId: string | null;
  showPrices: boolean;
  items: {
    id: string;
    poNumber: string;
    description: string;
    available: number;
    uom: string;
    category: string;
    categoryLabel: string;
    unitPrice: number | null;
  }[];
  reasons: {
    value: string;
    label: string;
    description: string;
  }[];
  wrongTypes: {
    value: string;
    label: string;
  }[];
  conditions: {
    value: string;
    needsNotes: boolean;
  }[];
  pickupTypes: string[];
  urgencies: string[];
}
/** What the return form needs: the project's suppliers, one supplier's delivered items still open to return, and the choices. */
export function getReturnBuilder(input: GetReturnBuilderInput): Promise<GetReturnBuilderOutput> {
  const { id, ...rest } = input;
  return api.get<GetReturnBuilderOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/return-builder` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetRfiInput {
  id: string;
}
export interface GetRfiOutput {
  id: string;
  number: string;
  title: string;
  question: string;
  status: string;
  statusLabel: string;
  tone: "green" | "amber" | "red" | "neutral" | "__unknown__";
  urgencyLabel: string | null;
  fromCompany: string | null;
  toCompany: string | null;
  dueDate: string | null;
  yourMove: boolean;
  projectId: string;
  projectName: string;
  urgency: string;
  askedAt: string | null;
  answer: string | null;
  answeredAt: string | null;
  blockedOrders: {
    id: string;
    number: string;
    title: string;
  }[];
  actions: {
    canAnswer: boolean;
    canClose: boolean;
    canVoid: boolean;
  };
  url: string;
}
/** One RFI with its answer, the orders it holds up and what the caller may do with it. */
export function getRfi(input: GetRfiInput): Promise<GetRfiOutput> {
  const { id, ...rest } = input;
  return api.get<GetRfiOutput>(`/api/public/rfis/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"tone":{"enum":["green","amber","red","neutral"]}}}) as GetRfiOutput);
}

export interface GetScheduleInvoiceBuilderInput {
  id: string;
  edit?: string;
}
export interface GetScheduleInvoiceBuilderOutput {
  projectId: string;
  projectName: string;
  blocker: string | null;
  note: string | null;
  targets: {
    key: string;
    group: string;
    label: string;
    disabled: boolean;
    method: "lines" | "amount" | "__unknown__";
    retainagePct: number;
    problem: string | null;
    lines: {
      id: string;
      name: string;
      equipment: boolean;
      value: number;
      previousPct: number;
      previousAmount: number;
      remainingAmount: number;
      maxPct: number;
      startPct: number;
      startAmount: number;
    }[];
    order: {
      title: string;
      scope: string | null;
      ref: string;
      under: string;
      total: number;
      billed: number;
      remaining: number;
      previousPct: number;
      maxPct: number;
    } | null;
  }[];
  bulk: {
    orders: {
      id: string;
      label: string;
      detail: string;
      remaining: number;
      contractId: string;
    }[];
    partialNote: string | null;
  } | null;
  edit: {
    id: string;
    number: string;
    targetKey: string;
    periodStart: string | null;
    periodEnd: string | null;
    notes: string | null;
  } | null;
}
/** What the signed-in person's company can bill on a fixed-price project: each agreement's Schedule of Values, each approved change order, and several change orders at once; with edit, the invoice being revised. */
export function getScheduleInvoiceBuilder(input: GetScheduleInvoiceBuilderInput): Promise<GetScheduleInvoiceBuilderOutput> {
  const { id, ...rest } = input;
  return api.get<GetScheduleInvoiceBuilderOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/schedule-invoice` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"targets":{"items":{"props":{"method":{"enum":["lines","amount"]}}}}}}) as GetScheduleInvoiceBuilderOutput);
}

export interface GetTodayOutput {
  items: {
    id: string;
    kind: "invoice" | "order" | "field_report" | "invite" | "__unknown__";
    title: string;
    projectId: string;
    projectName: string;
    fromCompany: string | null;
    amount: number | null;
    since: string | null;
    url: string;
  }[];
}
/** What is waiting on the signed-in person's companies across their projects. */
export function getToday(): Promise<GetTodayOutput> {
  return api.get<GetTodayOutput>(`/api/public/today`).then((data) => _knownEnums(data, {"props":{"items":{"items":{"props":{"kind":{"enum":["invoice","order","field_report","invite"]}}}}}}) as GetTodayOutput);
}

export interface InviteCompanyMemberInput {
  email: string;
  role?: string;
}
export interface InviteCompanyMemberOutput {
  company: {
    id: string;
    name: string;
  } | null;
  canManage: boolean;
  isAdmin: boolean;
  allowJoinRequests: boolean;
  joinRequests: {
    id: string;
    name: string;
    detail: string;
  }[];
  members: {
    id: string;
    userId: string;
    name: string;
    email: string;
    jobTitle: string | null;
    role: string;
    roleLabel: string;
    mark: string | null;
    isSelf: boolean;
    seesEverything: boolean;
    scope: "org" | "assigned" | "__unknown__";
    projectsLine: string | null;
    assignedProjectIds: string[];
    permissions: {
      key: string;
      label: string;
      description: string;
      value: boolean;
    }[];
    canEdit: boolean;
    canChangeRole: boolean;
  }[];
  invites: {
    id: string;
    email: string;
    detail: string;
  }[];
  roles: {
    value: string;
    label: string;
  }[];
  jobTitles: string[];
  projects: {
    id: string;
    name: string;
    people: number;
  }[];
}
/** Invites a person to the caller's company by email, as the website's My Team page does. */
export function inviteCompanyMember(input: InviteCompanyMemberInput): Promise<InviteCompanyMemberOutput> {
  return api.post<InviteCompanyMemberOutput>(`/api/public/company-team/invites`, input).then((data) => _knownEnums(data, {"props":{"members":{"items":{"props":{"scope":{"enum":["org","assigned"]}}}}}}) as InviteCompanyMemberOutput);
}

export interface ListAlertsOutput {
  alerts: {
    id: string;
    title: string;
    body: string | null;
    createdAt: string | null;
    url: string;
  }[];
}
/** The signed-in person's unread alerts, newest first (the website's bell). */
export function listAlerts(): Promise<ListAlertsOutput> {
  return api.get<ListAlertsOutput>(`/api/public/alerts`);
}

export interface ListFieldReportRequestHistoryOutput {
  rows: {
    id: string;
    company: string;
    project: string;
    text: string;
    sentAt: string;
  }[];
}
/** Field Report requests the caller's company sent or received. */
export function listFieldReportRequestHistory(): Promise<ListFieldReportRequestHistoryOutput> {
  return api.get<ListFieldReportRequestHistoryOutput>(`/api/public/field-report-requests/history`);
}

export interface ListInvoicesInput {
  projectId: string;
}
export interface ListInvoicesOutput {
  invoices: {
    id: string;
    number: string;
    status: string;
    total: number;
    otherCompany: string | null;
    sentByMe: boolean;
    paymentSent: boolean;
    since: string | null;
    approvedAt?: string | null;
    todo: string | null;
  }[];
  newInvoice?: {
    label: string;
  } | null;
  newScheduleInvoice?: {
    label: string;
    blocker: string | null;
  } | null;
}
/** The invoices of one project that the signed-in person's companies sent or received. */
export function listInvoices(input: ListInvoicesInput): Promise<ListInvoicesOutput> {
  return api.get<ListInvoicesOutput>(`/api/public/invoices` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListProjectFieldReportsInput {
  id: string;
  today: string;
}
export interface ListProjectFieldReportsOutput {
  project: {
    id: string;
    name: string;
  };
  url: string;
  tiles: {
    label: string;
    value: string;
    sub: string;
    alert: boolean;
  }[];
  filters: {
    key: string;
    label: string;
    count: number;
  }[];
  reports: {
    id: string;
    date: string;
    company: string;
    status: string;
    title: string;
    itemCount: number;
    hours: number;
    photoCount: number;
    action: string;
    yourMove: boolean;
    search: string;
  }[];
  start?: string;
  draftId: string | null;
}
/** A project's Field Reports as the signed-in person's companies see them on the website's register. */
export function listProjectFieldReports(input: ListProjectFieldReportsInput): Promise<ListProjectFieldReportsOutput> {
  const { id, ...rest } = input;
  return api.get<ListProjectFieldReportsOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/field-reports` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface ListProjectOrdersInput {
  id: string;
}
export interface ListProjectOrdersOutput {
  project: {
    id: string;
    name: string;
  };
  title: string;
  abbrev: string;
  hero: {
    label: string;
    approved: number;
    requested: number;
    approvedPercent: number;
    caption: string;
    averageAge: string;
    open: number;
  } | null;
  tiles: {
    label: string;
    value: number;
    sub: string;
    tone: string;
  }[];
  filters: {
    key: string;
    label: string;
    count: number;
  }[];
  orders: {
    id: string;
    number: string | null;
    title: string;
    summary: string | null;
    scope: string | null;
    pricing: string | null;
    trail: {
      reached: number;
      pending: boolean;
      closed: boolean;
      label: string;
      tone: string;
    };
    amount: number;
    cost: number | null;
    billing: string | null;
    age: string;
    stale: boolean;
    yourMove: boolean;
    closed: boolean;
    correction: string | null;
    filters: string[];
    work?: {
      label: string;
      step: number;
      done: number;
      total: number;
    };
  }[];
  url: string;
  create?: string;
  quotes?: {
    label: string;
    count: number;
  };
}
/** A project's change orders or work orders as the signed-in person's company sees them on the website's list. */
export function listProjectOrders(input: ListProjectOrdersInput): Promise<ListProjectOrdersOutput> {
  const { id, ...rest } = input;
  return api.get<ListProjectOrdersOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/orders` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface ListProjectProposalsInput {
  id: string;
}
export interface ListProjectProposalsOutput {
  project: {
    id: string;
    name: string;
  };
  proposals: {
    id: string;
    number: string;
    status: string;
    statusLabel: string;
    title: string;
    items: number;
    client: string;
    schedule: string | null;
    total: number;
    next: {
      status: string;
      label: string;
    } | null;
  }[];
  blocked: string | null;
}
/** The quotes / proposals the caller's company has written on a project, as the website's card lists them. */
export function listProjectProposals(input: ListProjectProposalsInput): Promise<ListProjectProposalsOutput> {
  const { id, ...rest } = input;
  return api.get<ListProjectProposalsOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/proposals` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface ListProjectPurchaseOrdersInput {
  id: string;
}
export interface ListProjectPurchaseOrdersOutput {
  project: {
    id: string;
    name: string;
  };
  url: string;
  hero: {
    label: string;
    received: number | null;
    committed: number | null;
    receivedPercent: number;
    caption: string;
    inTransit: number | null;
    late: number | null;
    open: number;
  } | null;
  tiles: {
    label: string;
    value: number | null;
    sub: string;
    tone: string;
  }[];
  needsAction: {
    text: string;
    total: number | null;
  } | null;
  note: string | null;
  groups: {
    key: string;
    label: string;
    count: number;
  }[];
  filters: {
    key: string;
    label: string;
    count: number;
  }[];
  orders: {
    id: string;
    number: string;
    supplier: string | null;
    status: string;
    lifecycle: string;
    stages: {
      label: string;
      state: string;
      at: string | null;
    }[];
    itemCount: number;
    createdAt: string;
    total: number | null;
    priceHidden: boolean;
    invoiced: boolean;
    supplierRaised: boolean;
    estimate: {
      pack: string | null;
      estimated: number | null;
      difference: number | null;
    } | null;
    yourMove: boolean;
    group: string | null;
    filters: string[];
  }[];
  create?: string;
}
/** A project's purchase orders as the signed-in person's company sees them on the website's list. */
export function listProjectPurchaseOrders(input: ListProjectPurchaseOrdersInput): Promise<ListProjectPurchaseOrdersOutput> {
  const { id, ...rest } = input;
  return api.get<ListProjectPurchaseOrdersOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/purchase-orders` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface ListProjectReturnsInput {
  id: string;
}
export interface ListProjectReturnsOutput {
  project: {
    id: string;
    name: string;
  };
  returns: {
    id: string;
    number: string;
    status: string;
    statusLabel: string;
    tone: "green" | "amber" | "red" | "neutral" | "__unknown__";
    reasonLine: string;
    itemCount: number;
    pickupDate: string | null;
    urgency: string | null;
    credit: string | null;
  }[];
  filters: {
    key: string;
    label: string;
    count: number;
  }[];
  canCreate: boolean;
  url: string;
}
/** A project's material returns as the signed-in person's company sees them, newest first, with the status filter. */
export function listProjectReturns(input: ListProjectReturnsInput): Promise<ListProjectReturnsOutput> {
  const { id, ...rest } = input;
  return api.get<ListProjectReturnsOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/returns` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"returns":{"items":{"props":{"tone":{"enum":["green","amber","red","neutral"]}}}}}}) as ListProjectReturnsOutput);
}

export interface ListProjectRfisInput {
  id: string;
}
export interface ListProjectRfisOutput {
  project: {
    id: string;
    name: string;
  };
  rfis: {
    id: string;
    number: string;
    title: string;
    question: string;
    status: string;
    statusLabel: string;
    tone: "green" | "amber" | "red" | "neutral" | "__unknown__";
    urgencyLabel: string | null;
    fromCompany: string | null;
    toCompany: string | null;
    dueDate: string | null;
    yourMove: boolean;
  }[];
  filters: {
    key: string;
    label: string;
    count: number;
  }[];
  canCreate: boolean;
  recipients: {
    id: string;
    name: string;
  }[];
  urgencies: {
    value: string;
    label: string;
  }[];
  url: string;
}
/** A project's RFIs, newest first, with the status tabs and the companies a new one can go to. */
export function listProjectRfis(input: ListProjectRfisInput): Promise<ListProjectRfisOutput> {
  const { id, ...rest } = input;
  return api.get<ListProjectRfisOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/rfis` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"rfis":{"items":{"props":{"tone":{"enum":["green","amber","red","neutral"]}}}}}}) as ListProjectRfisOutput);
}

export interface ListProjectsOutput {
  projects: {
    id: string;
    name: string;
    place: string | null;
    status: string;
    kind: string | null;
    role: string | null;
    updatedAt: string | null;
    url: string;
    money?: {
      health: "green" | "amber" | "red" | "neutral" | "__unknown__";
      healthLabel: string;
      progressPct: number | null;
      contractLabel: string;
      contract: number;
      margin: number | null;
      marginPct: number | null;
      costLabel: string | null;
      costs: number | null;
      unbilled: number;
    } | null;
    nextAction?: {
      label: string;
      tone: "urgent" | "normal" | "neutral" | "__unknown__";
      opens: "order" | "invoice" | "project" | "__unknown__";
      id: string;
    } | null;
  }[];
}
/** The projects the signed-in person's companies own or have joined, running jobs first. */
export function listProjects(): Promise<ListProjectsOutput> {
  return api.get<ListProjectsOutput>(`/api/public/projects`).then((data) => _knownEnums(data, {"props":{"projects":{"items":{"props":{"money":{"anyOf":{"object":{"props":{"health":{"enum":["green","amber","red","neutral"]}}}}},"nextAction":{"anyOf":{"object":{"props":{"tone":{"enum":["urgent","normal","neutral"]},"opens":{"enum":["order","invoice","project"]}}}}}}}}}}) as ListProjectsOutput);
}

export interface ListRemindersOutput {
  reminders: {
    id: string;
    title: string;
    dueAt: string;
    project: string | null;
  }[];
  projects: {
    id: string;
    name: string;
  }[];
  canAdd: boolean;
}
/** The caller's own open reminders. */
export function listReminders(): Promise<ListRemindersOutput> {
  return api.get<ListRemindersOutput>(`/api/public/reminders`);
}

export interface MarkAlertReadInput {
  id: string;
}
export interface MarkAlertReadOutput {
  id: string;
}
/** Marks one of the signed-in person's alerts as read. */
export function markAlertRead(input: MarkAlertReadInput): Promise<MarkAlertReadOutput> {
  const { id, ...rest } = input;
  return api.post<MarkAlertReadOutput>(`/api/public/alerts/${encodeURIComponent(String(id))}/read`, rest);
}

export interface PreviewInvoiceInput {
  id: string;
  edit?: string;
  /**
   * @maxItems 200
   */
  orderIds: string[];
  /**
   * @maxItems 4000
   */
  selectedItems: string[];
  itemPct: {
    [k: string]: number | undefined;
  };
  itemNote: {
    [k: string]: string | undefined;
  };
  percentById: {
    [k: string]: number | undefined;
  };
  workNoteById: {
    [k: string]: string | undefined;
  };
  mode: "per_co" | "aggregate";
}
export interface PreviewInvoiceOutput {
  lines: {
    description: string;
    workDone: string | null;
    type: string;
    amount: number;
  }[];
  subtotal: number;
}
/** The lines and subtotal an invoice would carry for the ticked orders and items, worked out with the website's rules. */
export function previewInvoice(input: PreviewInvoiceInput): Promise<PreviewInvoiceOutput> {
  const { id, ...rest } = input;
  return api.post<PreviewInvoiceOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/invoice-builder`, rest);
}

export interface PreviewPurchaseOrderInput {
  id: string;
  editing?: string;
  supplierId: string;
  deliveryDay?: string;
  notes?: string;
  taxPercent?: number;
  pack?: {
    estimateId: string;
    name: string;
  };
  packModified?: boolean;
  /**
   * @maxItems 500
   */
  lines: {
    key: string;
    catalogItemId?: string;
    estimateItemId?: string;
    lineId?: string;
    byPackage?: boolean;
    count: number;
    lengthFt?: number;
    note?: string;
  }[];
}
export interface PreviewPurchaseOrderOutput {
  supplier: string;
  delivery: string;
  pack: string | null;
  lines: {
    key: string;
    name: string;
    detail: string | null;
    quantity: string;
    tag: string | null;
    unitPrice: number | null;
    total: number | null;
    note: string | null;
    edit: {
      kind: string;
      count: number;
      lengthFt: number | null;
      packageName: string | null;
      packageSize: number | null;
      unit: string;
      canSwitch: boolean;
      whole: boolean;
    };
  }[];
  totals: {
    estimate: number;
    additional: number;
    subtotal: number;
    taxPercent: number;
    tax: number;
    total: number;
    unpriced: number;
  } | null;
  summary: string;
}
/** The items list and review of a purchase order being built or edited, priced from the database; saves nothing. */
export function previewPurchaseOrder(input: PreviewPurchaseOrderInput): Promise<PreviewPurchaseOrderOutput> {
  const { id, ...rest } = input;
  return api.post<PreviewPurchaseOrderOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/purchase-order-preview`, rest);
}

export interface PriceReturnInput {
  id: string;
  /**
   * @maxItems 200
   */
  prices: {
    id: string;
    unitPrice: number;
  }[];
  restockingType: "None" | "Percent" | "Flat";
  restockingValue: number;
}
export interface PriceReturnOutput {
  id: string;
  number: string;
  status: string;
  statusLabel: string;
  tone: "green" | "amber" | "red" | "neutral" | "__unknown__";
  reasonLine: string;
  itemCount: number;
  pickupDate: string | null;
  urgency: string | null;
  credit: string | null;
  projectId: string;
  projectName: string;
  headerLine: string;
  supplierName: string | null;
  createdByName: string | null;
  logistics: {
    label: string;
    value: string;
  }[];
  items: {
    id: string;
    description: string;
    reason: string | null;
    qty: number;
    qtyOf: number | null;
    uom: string;
    condition: string;
    conditionNotes: string | null;
    returnable: string;
    returnableTone: "green" | "amber" | "red" | "neutral" | "__unknown__";
    nonreturnableReason: string | null;
    originalPrice: string | null;
    unitCredit: string | null;
    lineTotal: string | null;
  }[];
  money: {
    subtotal: string;
    restockingLabel: string;
    restocking: string;
    net: string;
    pending: boolean;
  } | null;
  actions: {
    canSubmit: boolean;
    canDelete: boolean;
    canRemind: boolean;
    canBeginReview: boolean;
    canReview: boolean;
    canSchedule: boolean;
    canMarkPickedUp: boolean;
    canPrice: boolean;
    canClose: boolean;
  };
  review:
    | {
        id: string;
        description: string;
        detail: string;
        requested: number;
        uom: string;
        flag: string;
        reason: string;
        acceptedQty: number;
        unitCredit: number;
      }[]
    | null;
  pricing:
    | {
        id: string;
        description: string;
        qty: number;
        unitPrice: number;
      }[]
    | null;
  url: string;
}
/** The supplier's final credit for a picked-up return. */
export function priceReturn(input: PriceReturnInput): Promise<PriceReturnOutput> {
  const { id, ...rest } = input;
  return api.post<PriceReturnOutput>(`/api/public/returns/${encodeURIComponent(String(id))}/price`, rest).then((data) => _knownEnums(data, {"props":{"tone":{"enum":["green","amber","red","neutral"]},"items":{"items":{"props":{"returnableTone":{"enum":["green","amber","red","neutral"]}}}}}}) as PriceReturnOutput);
}

export interface RecallOrderInput {
  id: string;
}
export interface RecallOrderOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Takes an order the caller's company sent for approval back to a draft, with the website's history line and alert to the reviewing company. */
export function recallOrder(input: RecallOrderInput): Promise<RecallOrderOutput> {
  const { id, ...rest } = input;
  return api.post<RecallOrderOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/recall`, rest);
}

export interface RecordInvoicePaymentSentInput {
  id: string;
  date: string;
  method?: string;
  reference?: string;
  note?: string;
}
export interface RecordInvoicePaymentSentOutput {
  id: string;
  number: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  toCompany: string | null;
  sentByMe: boolean;
  receivedByMe: boolean;
  total: number;
  subtotal: number | null;
  retainage: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  submittedAt: string | null;
  approvedAt?: string | null;
  notes: string | null;
  rejectionReason: string | null;
  voidReason: string | null;
  paymentSent: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  paymentReceived: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  lines: {
    id: string;
    description: string;
    amount: number;
    note: string | null;
    rejectionReason: string | null;
  }[];
  history: {
    id: string;
    label: string;
    at: string | null;
    company: string | null;
    payment: {
      date: string | null;
      method: string | null;
      reference: string | null;
      note: string | null;
    };
    reason: string | null;
  }[];
  documentUrl: string | null;
  actions: {
    canApprove: boolean;
    canReject: boolean;
    canRecordSent: boolean;
    canConfirmReceived: boolean;
    canRemoveSent: boolean;
    canRemoveReceived: boolean;
    canRejectLines?: boolean;
    canSubmit?: boolean;
    canEdit?: boolean;
    canDelete?: boolean;
    canRevise?: boolean;
    canVoid?: boolean;
    canEditSchedule?: boolean;
    canReviseSchedule?: boolean;
  };
  url: string;
}
/** The paying company records that it sent payment; the invoice stays unpaid until the issuer confirms. */
export function recordInvoicePaymentSent(input: RecordInvoicePaymentSentInput): Promise<RecordInvoicePaymentSentOutput> {
  const { id, ...rest } = input;
  return api.post<RecordInvoicePaymentSentOutput>(`/api/public/invoices/${encodeURIComponent(String(id))}/payment-sent`, rest);
}

export interface RegisterPushDeviceInput {
  platform: "ios" | "android";
  token: string;
  appVersion?: string;
}
export interface RegisterPushDeviceOutput {
  registered: boolean;
}
/** Registers the phone in the caller's hand for push alerts; a phone that changed hands moves to the caller. */
export function registerPushDevice(input: RegisterPushDeviceInput): Promise<RegisterPushDeviceOutput> {
  return api.post<RegisterPushDeviceOutput>(`/api/public/push-devices`, input);
}

export interface RejectInvoiceInput {
  id: string;
  reason: string;
}
export interface RejectInvoiceOutput {
  id: string;
  number: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  toCompany: string | null;
  sentByMe: boolean;
  receivedByMe: boolean;
  total: number;
  subtotal: number | null;
  retainage: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  submittedAt: string | null;
  approvedAt?: string | null;
  notes: string | null;
  rejectionReason: string | null;
  voidReason: string | null;
  paymentSent: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  paymentReceived: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  lines: {
    id: string;
    description: string;
    amount: number;
    note: string | null;
    rejectionReason: string | null;
  }[];
  history: {
    id: string;
    label: string;
    at: string | null;
    company: string | null;
    payment: {
      date: string | null;
      method: string | null;
      reference: string | null;
      note: string | null;
    };
    reason: string | null;
  }[];
  documentUrl: string | null;
  actions: {
    canApprove: boolean;
    canReject: boolean;
    canRecordSent: boolean;
    canConfirmReceived: boolean;
    canRemoveSent: boolean;
    canRemoveReceived: boolean;
    canRejectLines?: boolean;
    canSubmit?: boolean;
    canEdit?: boolean;
    canDelete?: boolean;
    canRevise?: boolean;
    canVoid?: boolean;
    canEditSchedule?: boolean;
    canReviseSchedule?: boolean;
  };
  url: string;
}
/** Returns a whole submitted invoice to the company that sent it, with a reason. */
export function rejectInvoice(input: RejectInvoiceInput): Promise<RejectInvoiceOutput> {
  const { id, ...rest } = input;
  return api.post<RejectInvoiceOutput>(`/api/public/invoices/${encodeURIComponent(String(id))}/reject`, rest);
}

export interface RemoveCompanyMemberInput {
  id: string;
}
export interface RemoveCompanyMemberOutput {
  company: {
    id: string;
    name: string;
  } | null;
  canManage: boolean;
  isAdmin: boolean;
  allowJoinRequests: boolean;
  joinRequests: {
    id: string;
    name: string;
    detail: string;
  }[];
  members: {
    id: string;
    userId: string;
    name: string;
    email: string;
    jobTitle: string | null;
    role: string;
    roleLabel: string;
    mark: string | null;
    isSelf: boolean;
    seesEverything: boolean;
    scope: "org" | "assigned" | "__unknown__";
    projectsLine: string | null;
    assignedProjectIds: string[];
    permissions: {
      key: string;
      label: string;
      description: string;
      value: boolean;
    }[];
    canEdit: boolean;
    canChangeRole: boolean;
  }[];
  invites: {
    id: string;
    email: string;
    detail: string;
  }[];
  roles: {
    value: string;
    label: string;
  }[];
  jobTitles: string[];
  projects: {
    id: string;
    name: string;
    people: number;
  }[];
}
/** Removes a person from the caller's company. */
export function removeCompanyMember(input: RemoveCompanyMemberInput): Promise<RemoveCompanyMemberOutput> {
  const { id, ...rest } = input;
  return api.delete<RemoveCompanyMemberOutput>(`/api/public/company-team/members/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"members":{"items":{"props":{"scope":{"enum":["org","assigned"]}}}}}}) as RemoveCompanyMemberOutput);
}

export interface RemoveEquipmentCostInput {
  id: string;
  today: string;
}
export interface RemoveEquipmentCostOutput {
  project: {
    id: string;
    name: string;
  };
  canAdd: boolean;
  total: number;
  summary: string;
  onRent: number;
  note: string;
  avoid: string;
  entries: {
    id: string;
    description: string;
    details: string;
    rental: string;
    onRent: boolean;
    amount: number;
    hasDocument: boolean;
  }[];
  url: string;
}
/** Removes one of the caller's company's equipment costs and its attached invoice. */
export function removeEquipmentCost(input: RemoveEquipmentCostInput): Promise<RemoveEquipmentCostOutput> {
  const { id, ...rest } = input;
  return api.delete<RemoveEquipmentCostOutput>(`/api/public/equipment-costs/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface RemoveFieldReportItemInput {
  id: string;
}
export interface RemoveFieldReportItemOutput {
  id: string;
  projectId: string;
  projectName: string;
  date: string;
  number: string;
  crew: string;
  reviewer: string;
  status: string;
  stats: {
    value: string;
    label: string;
  }[];
  draft: {
    text: string;
    kinds: {
      key: string;
      label: string;
    }[];
    hasVoiceNote: boolean;
    transcript?: string | null;
    submitBlocker: string | null;
    catalogs?: {
      id: string;
      name: string;
    }[];
  } | null;
  canReview: boolean;
  items: {
    id: string;
    kind: string;
    kindLabel: string;
    description: string;
    status: string;
    statusLabel: string;
    meta: string | null;
    location: string | null;
    quantity: number | null;
    unit: string | null;
    product: string | null;
    holdReason: string | null;
    canDecide: boolean;
    canRemove: boolean;
    orderId: string | null;
    purchaseOrderId: string | null;
    convert?: {
      kind: string;
      label: string;
    };
    materialOrder?: {
      status: string;
      supplier: string;
    };
    receipt?: {
      canConfirm: boolean;
      unit: string;
      quantity: number | null;
      at: string | null;
      suggested: number | null;
    };
    request?: {
      kind: string;
      count: number;
      lengthFt: number | null;
      packageName: string | null;
      packageSize: number | null;
      unit: string;
      note: string | null;
    };
  }[];
  lanes: {
    key: string;
    title: string;
    description: string;
    items: {
      id: string;
      kind: string;
      kindLabel: string;
      description: string;
      status: string;
      statusLabel: string;
      meta: string | null;
      location: string | null;
      quantity: number | null;
      unit: string | null;
      product: string | null;
      holdReason: string | null;
      canDecide: boolean;
      canRemove: boolean;
      orderId: string | null;
      purchaseOrderId: string | null;
      convert?: {
        kind: string;
        label: string;
      };
      materialOrder?: {
        status: string;
        supplier: string;
      };
      receipt?: {
        canConfirm: boolean;
        unit: string;
        quantity: number | null;
        at: string | null;
        suggested: number | null;
      };
      request?: {
        kind: string;
        count: number;
        lengthFt: number | null;
        packageName: string | null;
        packageSize: number | null;
        unit: string;
        note: string | null;
      };
    }[];
  }[];
  source: {
    text: string | null;
    transcript: string | null;
    hasVoiceNote: boolean;
  } | null;
  photos: {
    id: string;
    url: string;
    caption: string | null;
    canRemove?: boolean;
  }[];
  summary: {
    released: number;
    total: number;
    note: string;
  };
  url: string;
}
/** Removes one item from the reporting company's own draft. */
export function removeFieldReportItem(input: RemoveFieldReportItemInput): Promise<RemoveFieldReportItemOutput> {
  const { id, ...rest } = input;
  return api.delete<RemoveFieldReportItemOutput>(`/api/public/field-report-items/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface RemoveFieldReportPhotoInput {
  id: string;
}
export interface RemoveFieldReportPhotoOutput {
  id: string;
  projectId: string;
  projectName: string;
  date: string;
  number: string;
  crew: string;
  reviewer: string;
  status: string;
  stats: {
    value: string;
    label: string;
  }[];
  draft: {
    text: string;
    kinds: {
      key: string;
      label: string;
    }[];
    hasVoiceNote: boolean;
    transcript?: string | null;
    submitBlocker: string | null;
    catalogs?: {
      id: string;
      name: string;
    }[];
  } | null;
  canReview: boolean;
  items: {
    id: string;
    kind: string;
    kindLabel: string;
    description: string;
    status: string;
    statusLabel: string;
    meta: string | null;
    location: string | null;
    quantity: number | null;
    unit: string | null;
    product: string | null;
    holdReason: string | null;
    canDecide: boolean;
    canRemove: boolean;
    orderId: string | null;
    purchaseOrderId: string | null;
    convert?: {
      kind: string;
      label: string;
    };
    materialOrder?: {
      status: string;
      supplier: string;
    };
    receipt?: {
      canConfirm: boolean;
      unit: string;
      quantity: number | null;
      at: string | null;
      suggested: number | null;
    };
    request?: {
      kind: string;
      count: number;
      lengthFt: number | null;
      packageName: string | null;
      packageSize: number | null;
      unit: string;
      note: string | null;
    };
  }[];
  lanes: {
    key: string;
    title: string;
    description: string;
    items: {
      id: string;
      kind: string;
      kindLabel: string;
      description: string;
      status: string;
      statusLabel: string;
      meta: string | null;
      location: string | null;
      quantity: number | null;
      unit: string | null;
      product: string | null;
      holdReason: string | null;
      canDecide: boolean;
      canRemove: boolean;
      orderId: string | null;
      purchaseOrderId: string | null;
      convert?: {
        kind: string;
        label: string;
      };
      materialOrder?: {
        status: string;
        supplier: string;
      };
      receipt?: {
        canConfirm: boolean;
        unit: string;
        quantity: number | null;
        at: string | null;
        suggested: number | null;
      };
      request?: {
        kind: string;
        count: number;
        lengthFt: number | null;
        packageName: string | null;
        packageSize: number | null;
        unit: string;
        note: string | null;
      };
    }[];
  }[];
  source: {
    text: string | null;
    transcript: string | null;
    hasVoiceNote: boolean;
  } | null;
  photos: {
    id: string;
    url: string;
    caption: string | null;
    canRemove?: boolean;
  }[];
  summary: {
    released: number;
    total: number;
    note: string;
  };
  url: string;
}
/** Takes a photo off the reporting company's own draft; only the person who added it can. */
export function removeFieldReportPhoto(input: RemoveFieldReportPhotoInput): Promise<RemoveFieldReportPhotoOutput> {
  const { id, ...rest } = input;
  return api.delete<RemoveFieldReportPhotoOutput>(`/api/public/field-report-photos/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface RemoveFinishingCostsInput {
  projectId: string;
}
export interface RemoveFinishingCostsOutput {
  saved: boolean;
}
/** Removes the company's saved finishing-cost number for a project, so the calculation is used again. */
export function removeFinishingCosts(input: RemoveFinishingCostsInput): Promise<RemoveFinishingCostsOutput> {
  return api.delete<RemoveFinishingCostsOutput>(`/api/public/reports/finishing-costs` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface RemoveInvoicePaymentInput {
  id: string;
  reason: string;
}
export interface RemoveInvoicePaymentOutput {
  id: string;
  number: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  toCompany: string | null;
  sentByMe: boolean;
  receivedByMe: boolean;
  total: number;
  subtotal: number | null;
  retainage: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  submittedAt: string | null;
  approvedAt?: string | null;
  notes: string | null;
  rejectionReason: string | null;
  voidReason: string | null;
  paymentSent: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  paymentReceived: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  lines: {
    id: string;
    description: string;
    amount: number;
    note: string | null;
    rejectionReason: string | null;
  }[];
  history: {
    id: string;
    label: string;
    at: string | null;
    company: string | null;
    payment: {
      date: string | null;
      method: string | null;
      reference: string | null;
      note: string | null;
    };
    reason: string | null;
  }[];
  documentUrl: string | null;
  actions: {
    canApprove: boolean;
    canReject: boolean;
    canRecordSent: boolean;
    canConfirmReceived: boolean;
    canRemoveSent: boolean;
    canRemoveReceived: boolean;
    canRejectLines?: boolean;
    canSubmit?: boolean;
    canEdit?: boolean;
    canDelete?: boolean;
    canRevise?: boolean;
    canVoid?: boolean;
    canEditSchedule?: boolean;
    canReviseSchedule?: boolean;
  };
  url: string;
}
/** A company removes its own payment entry (sent, or received) with a reason; the entry stays in the history. */
export function removeInvoicePayment(input: RemoveInvoicePaymentInput): Promise<RemoveInvoicePaymentOutput> {
  const { id, ...rest } = input;
  return api.post<RemoveInvoicePaymentOutput>(`/api/public/invoices/${encodeURIComponent(String(id))}/payment-remove`, rest);
}

export interface RemoveOrderEquipmentInput {
  id: string;
  rowId: string;
}
export interface RemoveOrderEquipmentOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Removes equipment the caller's company added to an order. */
export function removeOrderEquipment(input: RemoveOrderEquipmentInput): Promise<RemoveOrderEquipmentOutput> {
  const { id, rowId, ...rest } = input;
  return api.delete<RemoveOrderEquipmentOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/equipment/${encodeURIComponent(String(rowId))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface RemoveOrderLaborInput {
  id: string;
  entryId: string;
}
export interface RemoveOrderLaborOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Removes one of the caller's company's own billable entries while it is not locked or invoiced. */
export function removeOrderLabor(input: RemoveOrderLaborInput): Promise<RemoveOrderLaborOutput> {
  const { id, entryId, ...rest } = input;
  return api.delete<RemoveOrderLaborOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/labor/${encodeURIComponent(String(entryId))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface RemoveOrderMaterialInput {
  id: string;
  rowId: string;
}
export interface RemoveOrderMaterialOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Removes a material the caller's company added to an order. */
export function removeOrderMaterial(input: RemoveOrderMaterialInput): Promise<RemoveOrderMaterialOutput> {
  const { id, rowId, ...rest } = input;
  return api.delete<RemoveOrderMaterialOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/materials/${encodeURIComponent(String(rowId))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface RemoveProjectOwnerBillingInput {
  id: string;
}
export interface RemoveProjectOwnerBillingOutput {
  project: {
    id: string;
    name: string;
  };
  price: number | null;
  priceNote: string;
  billed: number;
  collected: number;
  billings: {
    id: string;
    number: string | null;
    billed: number;
    collected: number;
    billedAt: string;
    collectedAt: string | null;
    notes: string | null;
    fullyCollected: boolean;
  }[];
  url: string;
}
/** Deletes one owner billing record. */
export function removeProjectOwnerBilling(input: RemoveProjectOwnerBillingInput): Promise<RemoveProjectOwnerBillingOutput> {
  const { id, ...rest } = input;
  return api.delete<RemoveProjectOwnerBillingOutput>(`/api/public/owner-billings/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface RequestOrderOutsideApprovalInput {
  id: string;
  type: "owner" | "architect";
  email: string;
}
export interface RequestOrderOutsideApprovalOutput {
  order: {
    id: string;
    number: string | null;
    title: string;
    kind: string;
    status: string;
    projectId: string;
    projectName: string;
    fromCompany: string | null;
    submittedAt: string | null;
    pricing: string | null;
    reason: string | null;
    reasonNote: string | null;
    location: string | null;
    amount: number | null;
    amountLabel: string | null;
    sentBackNote: string | null;
    items: {
      id: string;
      name: string;
      description: string | null;
      location: string | null;
      decision: string | null;
      rejectionReason: string | null;
      review?: string | null;
      amount?: number | null;
      hours?: number | null;
      completedOn?: string | null;
    }[];
    review: {
      canApprove: boolean;
      approveLabel: string;
      asksOwnerBilling: boolean;
      canSendBack: boolean;
      sendBackLabel: string;
      note: string | null;
    };
    crewReview?: {
      submissionId: string;
      crewName: string;
      versionLabel: string;
      total: number;
      entries: {
        id: string;
        itemName: string;
        date: string | null;
        detail: string;
        amount: number;
      }[];
    } | null;
    forward?: {
      canSend: boolean;
      label: string;
      toCompany: string | null;
      note: string | null;
    } | null;
    send?: {
      kind: string;
      canSend: boolean;
      label: string;
      toCompany: string | null;
      amount: number | null;
      confirm: string;
      note: string | null;
    } | null;
    recall?: {
      label: string;
      confirm: string;
    } | null;
    outside?: {
      summary: string;
      rows: {
        type: string;
        label: string;
        status: string;
        detail: string;
        rejectionNote: string | null;
        email: string | null;
        link: string | null;
        sendLabel: string;
        sendTitle: string;
        sendNote: string;
      }[];
    } | null;
    addItems?: string | null;
    trail?: {
      reached: number;
      pending: boolean;
      closed: boolean;
      label: string;
      tone: string;
    } | null;
    toCompany?: string | null;
    createdAt?: string | null;
    sheet?: {
      totalLabel: string;
      total: number | null;
      cost: number | null;
      billing: string | null;
      maximum: number | null;
      work: {
        label: string;
        startedOn: string | null;
        finishBy: string | null;
        completedOn: string | null;
        step?: number;
      };
      itemsCompleted: number;
      materialsBy: string;
      materials: {
        id: string;
        description: string;
        quantity: string;
      }[];
      equipmentBy: string;
      equipment: {
        id: string;
        description: string;
        note: string | null;
      }[];
      team: {
        id: string;
        name: string;
        role: string;
        status: string;
      }[];
      history: {
        id: string;
        at: string;
        by: string;
        text: string;
        detail: string | null;
        amount: number | null;
      }[];
    } | null;
    priceEntry?: {
      items: {
        id: string;
        total: number;
        entries: {
          id: string;
          date: string | null;
          mode: string;
          detail: string;
          amount: number;
          hours: number | null;
          workers: number | null;
          days: number | null;
          hoursPerDay: number | null;
          rate: number | null;
          flat: number | null;
          markupPercent: number;
          review: string | null;
          canEdit: boolean;
          lockNote: string | null;
        }[];
        canAdd: boolean;
        addLabel: string;
        note: string | null;
        canComplete: boolean;
        canReopen: boolean;
        completeNote: string | null;
      }[];
      labor: {
        rate: number | null;
        markupPercent: number | null;
        startsFlat: boolean;
        asksMarkup: boolean;
      };
      maximum: {
        amount: number;
        used: number;
        remaining: number;
      } | null;
      materials: {
        canAdd: boolean;
        asksMarkup: boolean;
        note: string | null;
        units: string[];
        rows: {
          id: string;
          description: string;
          quantity: number;
          unit: string;
          unitCost: number | null;
          markupPercent: number | null;
          amount: number | null;
          canEdit: boolean;
        }[];
      };
      equipment: {
        canAdd: boolean;
        asksMarkup: boolean;
        note: string | null;
        suggestions: string[];
        rows: {
          id: string;
          description: string;
          duration: string | null;
          cost: number | null;
          markupPercent: number | null;
          amount: number | null;
          canEdit: boolean;
          canRemove?: boolean;
        }[];
      };
      work: {
        canStart: boolean;
        canComplete: boolean;
        canReopen: boolean;
        completeLabel: string;
        confirm: string;
        asksDate: boolean;
        note: string | null;
      };
    } | null;
    url: string;
  };
  delivered: boolean;
}
/** Asks someone outside Ontime (owner, architect, or a General Contractor who is not on Ontime) to sign the order off: saves the signing link, emails it, and records it in the order's history, as the website's External Approvals card does. */
export function requestOrderOutsideApproval(input: RequestOrderOutsideApprovalInput): Promise<RequestOrderOutsideApprovalOutput> {
  const { id, ...rest } = input;
  return api.post<RequestOrderOutsideApprovalOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/outside-approval`, rest);
}

export interface ResendProjectInvitationInput {
  id: string;
  memberId: string;
}
export interface ResendProjectInvitationOutput {
  project: {
    id: string;
    name: string;
  };
  subtitle: string;
  members: {
    id: string;
    role: string;
    name: string;
    invited: boolean;
    carriesMaterials: boolean;
    canResend: boolean;
  }[];
  materials: string | null;
  supplier: string | null;
  url: string;
}
/** Sends an unanswered project invitation again. */
export function resendProjectInvitation(input: ResendProjectInvitationInput): Promise<ResendProjectInvitationOutput> {
  const { id, ...rest } = input;
  return api.post<ResendProjectInvitationOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/team`, rest);
}

export interface ReturnActionInput {
  id: string;
  action: "submit" | "remind" | "begin_review" | "reject" | "schedule" | "picked_up" | "close";
  pickupDate?: string;
}
export interface ReturnActionOutput {
  id: string;
  number: string;
  status: string;
  statusLabel: string;
  tone: "green" | "amber" | "red" | "neutral" | "__unknown__";
  reasonLine: string;
  itemCount: number;
  pickupDate: string | null;
  urgency: string | null;
  credit: string | null;
  projectId: string;
  projectName: string;
  headerLine: string;
  supplierName: string | null;
  createdByName: string | null;
  logistics: {
    label: string;
    value: string;
  }[];
  items: {
    id: string;
    description: string;
    reason: string | null;
    qty: number;
    qtyOf: number | null;
    uom: string;
    condition: string;
    conditionNotes: string | null;
    returnable: string;
    returnableTone: "green" | "amber" | "red" | "neutral" | "__unknown__";
    nonreturnableReason: string | null;
    originalPrice: string | null;
    unitCredit: string | null;
    lineTotal: string | null;
  }[];
  money: {
    subtotal: string;
    restockingLabel: string;
    restocking: string;
    net: string;
    pending: boolean;
  } | null;
  actions: {
    canSubmit: boolean;
    canDelete: boolean;
    canRemind: boolean;
    canBeginReview: boolean;
    canReview: boolean;
    canSchedule: boolean;
    canMarkPickedUp: boolean;
    canPrice: boolean;
    canClose: boolean;
  };
  review:
    | {
        id: string;
        description: string;
        detail: string;
        requested: number;
        uom: string;
        flag: string;
        reason: string;
        acceptedQty: number;
        unitCredit: number;
      }[]
    | null;
  pricing:
    | {
        id: string;
        description: string;
        qty: number;
        unitPrice: number;
      }[]
    | null;
  url: string;
}
/** Runs one of a return's buttons: submit, remind, begin review, reject, schedule pickup, mark picked up or close. */
export function returnAction(input: ReturnActionInput): Promise<ReturnActionOutput> {
  const { id, ...rest } = input;
  return api.post<ReturnActionOutput>(`/api/public/returns/${encodeURIComponent(String(id))}/action`, rest).then((data) => _knownEnums(data, {"props":{"tone":{"enum":["green","amber","red","neutral"]},"items":{"items":{"props":{"returnableTone":{"enum":["green","amber","red","neutral"]}}}}}}) as ReturnActionOutput);
}

export interface ReviewCrewHoursInput {
  id: string;
  submissionId: string;
  /**
   * @minItems 1
   * @maxItems 500
   */
  decisions: {
    entryId: string;
    accept: boolean;
    reason?: string;
  }[];
}
export interface ReviewCrewHoursOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Accepts or rejects every crew entry waiting on the signed-in person's company, in one review, through the website's own rules. */
export function reviewCrewHours(input: ReviewCrewHoursInput): Promise<ReviewCrewHoursOutput> {
  const { id, ...rest } = input;
  return api.post<ReviewCrewHoursOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/crew-hours`, rest);
}

export interface ReviewInvoiceLinesInput {
  id: string;
  /**
   * @minItems 1
   * @maxItems 500
   */
  rejections: {
    lineId: string;
    reason: string;
  }[];
}
export interface ReviewInvoiceLinesOutput {
  id: string;
  number: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  toCompany: string | null;
  sentByMe: boolean;
  receivedByMe: boolean;
  total: number;
  subtotal: number | null;
  retainage: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  submittedAt: string | null;
  approvedAt?: string | null;
  notes: string | null;
  rejectionReason: string | null;
  voidReason: string | null;
  paymentSent: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  paymentReceived: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  lines: {
    id: string;
    description: string;
    amount: number;
    note: string | null;
    rejectionReason: string | null;
  }[];
  history: {
    id: string;
    label: string;
    at: string | null;
    company: string | null;
    payment: {
      date: string | null;
      method: string | null;
      reference: string | null;
      note: string | null;
    };
    reason: string | null;
  }[];
  documentUrl: string | null;
  actions: {
    canApprove: boolean;
    canReject: boolean;
    canRecordSent: boolean;
    canConfirmReceived: boolean;
    canRemoveSent: boolean;
    canRemoveReceived: boolean;
    canRejectLines?: boolean;
    canSubmit?: boolean;
    canEdit?: boolean;
    canDelete?: boolean;
    canRevise?: boolean;
    canVoid?: boolean;
    canEditSchedule?: boolean;
    canReviseSchedule?: boolean;
  };
  url: string;
}
/** Approves a submitted invoice except the chosen lines, which return to the sender as a rejected invoice with a reason each. */
export function reviewInvoiceLines(input: ReviewInvoiceLinesInput): Promise<ReviewInvoiceLinesOutput> {
  const { id, ...rest } = input;
  return api.post<ReviewInvoiceLinesOutput>(`/api/public/invoices/${encodeURIComponent(String(id))}/review-lines`, rest);
}

export interface ReviewReturnInput {
  id: string;
  /**
   * @minItems 1
   * @maxItems 200
   */
  items: {
    id: string;
    returnable: boolean;
    reason: string;
    acceptedQty: number;
    unitCredit: number;
  }[];
  restockingType: "None" | "Percent" | "Flat";
  restockingValue: number;
}
export interface ReviewReturnOutput {
  id: string;
  number: string;
  status: string;
  statusLabel: string;
  tone: "green" | "amber" | "red" | "neutral" | "__unknown__";
  reasonLine: string;
  itemCount: number;
  pickupDate: string | null;
  urgency: string | null;
  credit: string | null;
  projectId: string;
  projectName: string;
  headerLine: string;
  supplierName: string | null;
  createdByName: string | null;
  logistics: {
    label: string;
    value: string;
  }[];
  items: {
    id: string;
    description: string;
    reason: string | null;
    qty: number;
    qtyOf: number | null;
    uom: string;
    condition: string;
    conditionNotes: string | null;
    returnable: string;
    returnableTone: "green" | "amber" | "red" | "neutral" | "__unknown__";
    nonreturnableReason: string | null;
    originalPrice: string | null;
    unitCredit: string | null;
    lineTotal: string | null;
  }[];
  money: {
    subtotal: string;
    restockingLabel: string;
    restocking: string;
    net: string;
    pending: boolean;
  } | null;
  actions: {
    canSubmit: boolean;
    canDelete: boolean;
    canRemind: boolean;
    canBeginReview: boolean;
    canReview: boolean;
    canSchedule: boolean;
    canMarkPickedUp: boolean;
    canPrice: boolean;
    canClose: boolean;
  };
  review:
    | {
        id: string;
        description: string;
        detail: string;
        requested: number;
        uom: string;
        flag: string;
        reason: string;
        acceptedQty: number;
        unitCredit: number;
      }[]
    | null;
  pricing:
    | {
        id: string;
        description: string;
        qty: number;
        unitPrice: number;
      }[]
    | null;
  url: string;
}
/** The supplier's decision on every item of a return with the credit it offers, which approves the return. */
export function reviewReturn(input: ReviewReturnInput): Promise<ReviewReturnOutput> {
  const { id, ...rest } = input;
  return api.post<ReviewReturnOutput>(`/api/public/returns/${encodeURIComponent(String(id))}/review`, rest).then((data) => _knownEnums(data, {"props":{"tone":{"enum":["green","amber","red","neutral"]},"items":{"items":{"props":{"returnableTone":{"enum":["green","amber","red","neutral"]}}}}}}) as ReviewReturnOutput);
}

export interface ReviseInvoiceInput {
  id: string;
}
export interface ReviseInvoiceOutput {
  id: string;
  number: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  toCompany: string | null;
  sentByMe: boolean;
  receivedByMe: boolean;
  total: number;
  subtotal: number | null;
  retainage: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  submittedAt: string | null;
  approvedAt?: string | null;
  notes: string | null;
  rejectionReason: string | null;
  voidReason: string | null;
  paymentSent: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  paymentReceived: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  lines: {
    id: string;
    description: string;
    amount: number;
    note: string | null;
    rejectionReason: string | null;
  }[];
  history: {
    id: string;
    label: string;
    at: string | null;
    company: string | null;
    payment: {
      date: string | null;
      method: string | null;
      reference: string | null;
      note: string | null;
    };
    reason: string | null;
  }[];
  documentUrl: string | null;
  actions: {
    canApprove: boolean;
    canReject: boolean;
    canRecordSent: boolean;
    canConfirmReceived: boolean;
    canRemoveSent: boolean;
    canRemoveReceived: boolean;
    canRejectLines?: boolean;
    canSubmit?: boolean;
    canEdit?: boolean;
    canDelete?: boolean;
    canRevise?: boolean;
    canVoid?: boolean;
    canEditSchedule?: boolean;
    canReviseSchedule?: boolean;
  };
  url: string;
}
/** Takes the company's own returned invoice back to a draft so it can be corrected and sent again. */
export function reviseInvoice(input: ReviseInvoiceInput): Promise<ReviseInvoiceOutput> {
  const { id, ...rest } = input;
  return api.post<ReviseInvoiceOutput>(`/api/public/invoices/${encodeURIComponent(String(id))}/revise`, rest);
}

export interface SaveBulkOrderInvoicesInput {
  id: string;
  /**
   * @minItems 1
   * @maxItems 200
   */
  orderIds: string[];
  combine: boolean;
  periodStart: string;
  periodEnd: string;
  notes?: string;
}
export interface SaveBulkOrderInvoicesOutput {
  count: number;
  firstId: string;
  message: string;
}
/** Bills several approved change orders in full as itemized drafts: one invoice per agreement, or one per change order. */
export function saveBulkOrderInvoices(input: SaveBulkOrderInvoicesInput): Promise<SaveBulkOrderInvoicesOutput> {
  const { id, ...rest } = input;
  return api.post<SaveBulkOrderInvoicesOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/bulk-invoices`, rest);
}

export interface SaveFieldReportRequestInput {
  id: string | null;
  projectId: string;
  targetCompanyId: string;
  recipientUserId: string | null;
  kind: "daily_report" | "progress_photos" | "material_needs";
  /**
   * @minItems 1
   * @maxItems 7
   */
  days: number[];
  sendTime: string;
  viaText: boolean;
  viaEmail: boolean;
  skipIfSubmitted: boolean;
  followupTime: string | null;
  enabled: boolean;
}
export interface SaveFieldReportRequestOutput {
  sent: {
    id: string;
    direction: "sent" | "received" | "__unknown__";
    company: string;
    detail: string;
    projectId: string;
    project: string;
    targetCompanyId: string;
    kind: string;
    kindLabel: string;
    when: string;
    channels: string[];
    textsNotSetUp: boolean;
    status: {
      label: string;
      tone: "green" | "amber" | "neutral" | "__unknown__";
    };
    enabled: boolean;
    recipientUserId: string | null;
    days: number[];
    sendTime: string;
    viaText: boolean;
    viaEmail: boolean;
    skipIfSubmitted: boolean;
    followupTime: string | null;
  }[];
  received: {
    id: string;
    direction: "sent" | "received" | "__unknown__";
    company: string;
    detail: string;
    projectId: string;
    project: string;
    targetCompanyId: string;
    kind: string;
    kindLabel: string;
    when: string;
    channels: string[];
    textsNotSetUp: boolean;
    status: {
      label: string;
      tone: "green" | "amber" | "neutral" | "__unknown__";
    };
    enabled: boolean;
    recipientUserId: string | null;
    days: number[];
    sendTime: string;
    viaText: boolean;
    viaEmail: boolean;
    skipIfSubmitted: boolean;
    followupTime: string | null;
  }[];
  targets: {
    projectId: string;
    project: string;
    companyId: string;
    company: string;
    leadName: string | null;
    people: {
      userId: string;
      name: string;
    }[];
  }[];
  uncovered: {
    projectId: string;
    project: string;
    companyId: string;
    company: string;
  }[];
  kinds: {
    value: string;
    label: string;
  }[];
  days: {
    value: number;
    short: string;
    label: string;
  }[];
  hours: {
    value: string;
    label: string;
  }[];
  defaults: {
    kind: string;
    days: number[];
    sendTime: string;
    viaText: boolean;
    viaEmail: boolean;
    skipIfSubmitted: boolean;
    followupTime: string | null;
  };
}
/** Creates or changes one request to a company the caller's company hired. */
export function saveFieldReportRequest(input: SaveFieldReportRequestInput): Promise<SaveFieldReportRequestOutput> {
  return api.post<SaveFieldReportRequestOutput>(`/api/public/field-report-requests`, input).then((data) => _knownEnums(data, {"props":{"sent":{"items":{"props":{"direction":{"enum":["sent","received"]},"status":{"props":{"tone":{"enum":["green","amber","neutral"]}}}}}},"received":{"items":{"props":{"direction":{"enum":["sent","received"]},"status":{"props":{"tone":{"enum":["green","amber","neutral"]}}}}}}}}) as SaveFieldReportRequestOutput);
}

export interface SaveFieldReportTextInput {
  id: string;
  text: string;
}
export interface SaveFieldReportTextOutput {
  id: string;
  projectId: string;
  projectName: string;
  date: string;
  number: string;
  crew: string;
  reviewer: string;
  status: string;
  stats: {
    value: string;
    label: string;
  }[];
  draft: {
    text: string;
    kinds: {
      key: string;
      label: string;
    }[];
    hasVoiceNote: boolean;
    transcript?: string | null;
    submitBlocker: string | null;
    catalogs?: {
      id: string;
      name: string;
    }[];
  } | null;
  canReview: boolean;
  items: {
    id: string;
    kind: string;
    kindLabel: string;
    description: string;
    status: string;
    statusLabel: string;
    meta: string | null;
    location: string | null;
    quantity: number | null;
    unit: string | null;
    product: string | null;
    holdReason: string | null;
    canDecide: boolean;
    canRemove: boolean;
    orderId: string | null;
    purchaseOrderId: string | null;
    convert?: {
      kind: string;
      label: string;
    };
    materialOrder?: {
      status: string;
      supplier: string;
    };
    receipt?: {
      canConfirm: boolean;
      unit: string;
      quantity: number | null;
      at: string | null;
      suggested: number | null;
    };
    request?: {
      kind: string;
      count: number;
      lengthFt: number | null;
      packageName: string | null;
      packageSize: number | null;
      unit: string;
      note: string | null;
    };
  }[];
  lanes: {
    key: string;
    title: string;
    description: string;
    items: {
      id: string;
      kind: string;
      kindLabel: string;
      description: string;
      status: string;
      statusLabel: string;
      meta: string | null;
      location: string | null;
      quantity: number | null;
      unit: string | null;
      product: string | null;
      holdReason: string | null;
      canDecide: boolean;
      canRemove: boolean;
      orderId: string | null;
      purchaseOrderId: string | null;
      convert?: {
        kind: string;
        label: string;
      };
      materialOrder?: {
        status: string;
        supplier: string;
      };
      receipt?: {
        canConfirm: boolean;
        unit: string;
        quantity: number | null;
        at: string | null;
        suggested: number | null;
      };
      request?: {
        kind: string;
        count: number;
        lengthFt: number | null;
        packageName: string | null;
        packageSize: number | null;
        unit: string;
        note: string | null;
      };
    }[];
  }[];
  source: {
    text: string | null;
    transcript: string | null;
    hasVoiceNote: boolean;
  } | null;
  photos: {
    id: string;
    url: string;
    caption: string | null;
    canRemove?: boolean;
  }[];
  summary: {
    released: number;
    total: number;
    note: string;
  };
  url: string;
}
/** Saves the written update on the reporting company's own draft. */
export function saveFieldReportText(input: SaveFieldReportTextInput): Promise<SaveFieldReportTextOutput> {
  const { id, ...rest } = input;
  return api.put<SaveFieldReportTextOutput>(`/api/public/field-reports/${encodeURIComponent(String(id))}`, rest);
}

export interface SaveFieldReportVoiceNoteInput {
  id: string;
  audio: string;
  type: string;
}
export interface SaveFieldReportVoiceNoteOutput {
  id: string;
  projectId: string;
  projectName: string;
  date: string;
  number: string;
  crew: string;
  reviewer: string;
  status: string;
  stats: {
    value: string;
    label: string;
  }[];
  draft: {
    text: string;
    kinds: {
      key: string;
      label: string;
    }[];
    hasVoiceNote: boolean;
    transcript?: string | null;
    submitBlocker: string | null;
    catalogs?: {
      id: string;
      name: string;
    }[];
  } | null;
  canReview: boolean;
  items: {
    id: string;
    kind: string;
    kindLabel: string;
    description: string;
    status: string;
    statusLabel: string;
    meta: string | null;
    location: string | null;
    quantity: number | null;
    unit: string | null;
    product: string | null;
    holdReason: string | null;
    canDecide: boolean;
    canRemove: boolean;
    orderId: string | null;
    purchaseOrderId: string | null;
    convert?: {
      kind: string;
      label: string;
    };
    materialOrder?: {
      status: string;
      supplier: string;
    };
    receipt?: {
      canConfirm: boolean;
      unit: string;
      quantity: number | null;
      at: string | null;
      suggested: number | null;
    };
    request?: {
      kind: string;
      count: number;
      lengthFt: number | null;
      packageName: string | null;
      packageSize: number | null;
      unit: string;
      note: string | null;
    };
  }[];
  lanes: {
    key: string;
    title: string;
    description: string;
    items: {
      id: string;
      kind: string;
      kindLabel: string;
      description: string;
      status: string;
      statusLabel: string;
      meta: string | null;
      location: string | null;
      quantity: number | null;
      unit: string | null;
      product: string | null;
      holdReason: string | null;
      canDecide: boolean;
      canRemove: boolean;
      orderId: string | null;
      purchaseOrderId: string | null;
      convert?: {
        kind: string;
        label: string;
      };
      materialOrder?: {
        status: string;
        supplier: string;
      };
      receipt?: {
        canConfirm: boolean;
        unit: string;
        quantity: number | null;
        at: string | null;
        suggested: number | null;
      };
      request?: {
        kind: string;
        count: number;
        lengthFt: number | null;
        packageName: string | null;
        packageSize: number | null;
        unit: string;
        note: string | null;
      };
    }[];
  }[];
  source: {
    text: string | null;
    transcript: string | null;
    hasVoiceNote: boolean;
  } | null;
  photos: {
    id: string;
    url: string;
    caption: string | null;
    canRemove?: boolean;
  }[];
  summary: {
    released: number;
    total: number;
    note: string;
  };
  url: string;
}
/** Saves a recording as the voice note of the reporting company's own draft, replacing an earlier one. */
export function saveFieldReportVoiceNote(input: SaveFieldReportVoiceNoteInput): Promise<SaveFieldReportVoiceNoteOutput> {
  const { id, ...rest } = input;
  return api.post<SaveFieldReportVoiceNoteOutput>(`/api/public/field-reports/${encodeURIComponent(String(id))}/voice-note`, rest);
}

export interface SaveFinishingCostsInput {
  projectId: string;
  end: string;
  cost: string;
  pendingCost?: string;
}
export interface SaveFinishingCostsOutput {
  saved: boolean;
}
/** Saves the company's own finishing-cost number for a project's report; it replaces the calculated one until removed. */
export function saveFinishingCosts(input: SaveFinishingCostsInput): Promise<SaveFinishingCostsOutput> {
  return api.put<SaveFinishingCostsOutput>(`/api/public/reports/finishing-costs`, input);
}

export interface SaveInvoiceInput {
  id: string;
  edit?: string;
  /**
   * @maxItems 200
   */
  orderIds: string[];
  /**
   * @maxItems 4000
   */
  selectedItems: string[];
  itemPct: {
    [k: string]: number | undefined;
  };
  itemNote: {
    [k: string]: string | undefined;
  };
  percentById: {
    [k: string]: number | undefined;
  };
  workNoteById: {
    [k: string]: string | undefined;
  };
  mode: "per_co" | "aggregate";
  periodStart: string;
  periodEnd: string;
  retainagePercent: number;
  contractId: string;
}
export interface SaveInvoiceOutput {
  id: string;
  number: string;
  message: string;
}
/** Saves a draft invoice made from orders, or rewrites the draft named in edit; the server works out every line and amount. */
export function saveInvoice(input: SaveInvoiceInput): Promise<SaveInvoiceOutput> {
  const { id, ...rest } = input;
  return api.post<SaveInvoiceOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/invoices`, rest);
}

export interface SavePurchaseOrderPricingInput {
  id: string;
  /**
   * @maxItems 2000
   */
  lines: {
    id: string;
    unitPrice: number;
    leadDays?: number | null;
  }[];
  taxPercent: number;
  share: boolean;
}
export interface SavePurchaseOrderPricingOutput {
  id: string;
  projectId: string | null;
  projectName: string | null;
  url: string;
  number: string;
  name: string;
  status: string;
  lifecycle: string;
  stages: {
    label: string;
    state: string;
    at: string | null;
  }[];
  supplier: string | null;
  supplierRaised: boolean;
  createdAt: string;
  scheduledFor: string | null;
  deliveredAt: string | null;
  notes: string | null;
  priceHidden: boolean;
  lines: {
    id: string;
    number: number;
    sku: string | null;
    description: string;
    detail: string | null;
    note: string | null;
    quantity: number;
    unit: string;
    unitPrice: number | null;
    total: number | null;
    unavailable: boolean;
    supplierNote: string | null;
    leadDays: number | null;
    change: string | null;
  }[];
  removed: {
    id: string;
    sku: string | null;
    description: string;
    quantity: number;
    unit: string;
  }[];
  totals: {
    subtotal: number;
    taxPercent: number;
    tax: number;
    total: number;
  } | null;
  timeline: {
    label: string;
    at: string | null;
  }[];
  actions: {
    key: string;
    label: string;
    blocked: string | null;
    style: string;
    confirm: {
      title: string;
      body: string;
      label: string;
    } | null;
    needs: string | null;
  }[];
  waiting: string | null;
  pricing: {
    taxPercent: number;
  } | null;
  canEdit?: boolean;
  extras?: {
    emailTo: string | null;
    invoice: {
      label: string;
    } | null;
  };
}
/** Saves the supplier's prices, lead times and sales tax on a purchase order, as a draft or shared with the buyer. */
export function savePurchaseOrderPricing(input: SavePurchaseOrderPricingInput): Promise<SavePurchaseOrderPricingOutput> {
  const { id, ...rest } = input;
  return api.post<SavePurchaseOrderPricingOutput>(`/api/public/purchase-orders/${encodeURIComponent(String(id))}/pricing`, rest);
}

export interface SaveScheduleInvoiceInput {
  id: string;
  edit?: string;
  target: string;
  /**
   * @maxItems 1000
   */
  lines: {
    id: string;
    pct?: number;
    amount?: number;
  }[];
  amount?: number;
  periodStart: string;
  periodEnd: string;
  notes?: string;
}
export interface SaveScheduleInvoiceOutput {
  id: string;
  number: string;
  message: string;
}
/** Saves a draft invoice billed against a Schedule of Values or one change order, or rewrites and resends the invoice named in edit; the server works out every amount. */
export function saveScheduleInvoice(input: SaveScheduleInvoiceInput): Promise<SaveScheduleInvoiceOutput> {
  const { id, ...rest } = input;
  return api.post<SaveScheduleInvoiceOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/schedule-invoice`, rest);
}

export interface SearchProjectCompaniesInput {
  query: string;
}
export interface SearchProjectCompaniesOutput {
  companies: {
    orgId: string;
    name: string;
    kind: string;
    suggestedRole: "General Contractor" | "Subcontractor" | "Crew" | "Supplier" | "__unknown__" | null;
    trade: string | null;
    contactName: string;
    contactEmail: string;
    place: string | null;
  }[];
}
/** Companies connected to the caller's company, to add to a project being created. */
export function searchProjectCompanies(input: SearchProjectCompaniesInput): Promise<SearchProjectCompaniesOutput> {
  return api.get<SearchProjectCompaniesOutput>(`/api/public/project-create/companies` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"companies":{"items":{"props":{"suggestedRole":{"anyOf":{"string":{"enum":["General Contractor","Subcontractor","Crew","Supplier"]}}}}}}}}) as SearchProjectCompaniesOutput);
}

export interface SendBackOrderInput {
  id: string;
  note: string;
}
export interface SendBackOrderOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Rejects an order waiting on the signed-in person's company, or returns a crew's order for correction, with a reason. */
export function sendBackOrder(input: SendBackOrderInput): Promise<SendBackOrderOutput> {
  const { id, ...rest } = input;
  return api.post<SendBackOrderOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/send-back`, rest);
}

export interface SendOrderInput {
  id: string;
}
export interface SendOrderOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Sends the order on from the caller's company by the website's own steps: submits or resubmits it for approval at the frozen price, hands a General Contractor's draft to the Subcontractor to price, or sends a Crew's pricing to the company that hired it. */
export function sendOrder(input: SendOrderInput): Promise<SendOrderOutput> {
  const { id, ...rest } = input;
  return api.post<SendOrderOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/send`, rest);
}

export interface SetCompanyLogoInput {
  image: string | null;
}
export interface SetCompanyLogoOutput {
  profile: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    contact: string;
    timezone: string;
    jobTitle: string | null;
    hourlyRate: number | null;
    isAdmin: boolean;
  };
  choices: {
    contactMethods: {
      value: string;
      label: string;
    }[];
    timezones: {
      value: string;
      label: string;
    }[];
    jobTitles: string[];
    trades: string[];
  };
  company: {
    id: string;
    name: string;
    nameLocked: boolean;
    kind: string;
    code: string;
    street: string;
    city: string;
    state: string;
    zip: string;
    phone: string;
    needsTrade: boolean;
    trade: string | null;
    tradeCustom: string;
    licenseNumber: string;
    insuranceExpires: string | null;
    logoUrl: string | null;
    canEdit: boolean;
  } | null;
  pricing: {
    hourlyRate: number | null;
    markupPercent: number | null;
    minimumCharge: number | null;
    crewSize: number | null;
    workdayHours: number | null;
    crewInputBase: boolean | null;
  } | null;
  notifications: {
    channels: {
      key: string;
      label: string;
      detail: string | null;
      value: boolean;
      locked: boolean;
    }[];
    groups: {
      title: string;
      items: {
        key: string;
        label: string;
        detail: string | null;
        value: boolean;
        locked: boolean;
      }[];
    }[];
  };
  textSignUpUrl: string;
  deletion: {
    removed: string[];
    kept: string;
  };
}
/** Replaces the company logo shown on invoices, purchase orders and other documents, or removes it. */
export function setCompanyLogo(input: SetCompanyLogoInput): Promise<SetCompanyLogoOutput> {
  return api.post<SetCompanyLogoOutput>(`/api/public/account/logo`, input);
}

export interface SetFieldReportRequestEnabledInput {
  id: string;
  enabled: boolean;
}
export interface SetFieldReportRequestEnabledOutput {
  sent: {
    id: string;
    direction: "sent" | "received" | "__unknown__";
    company: string;
    detail: string;
    projectId: string;
    project: string;
    targetCompanyId: string;
    kind: string;
    kindLabel: string;
    when: string;
    channels: string[];
    textsNotSetUp: boolean;
    status: {
      label: string;
      tone: "green" | "amber" | "neutral" | "__unknown__";
    };
    enabled: boolean;
    recipientUserId: string | null;
    days: number[];
    sendTime: string;
    viaText: boolean;
    viaEmail: boolean;
    skipIfSubmitted: boolean;
    followupTime: string | null;
  }[];
  received: {
    id: string;
    direction: "sent" | "received" | "__unknown__";
    company: string;
    detail: string;
    projectId: string;
    project: string;
    targetCompanyId: string;
    kind: string;
    kindLabel: string;
    when: string;
    channels: string[];
    textsNotSetUp: boolean;
    status: {
      label: string;
      tone: "green" | "amber" | "neutral" | "__unknown__";
    };
    enabled: boolean;
    recipientUserId: string | null;
    days: number[];
    sendTime: string;
    viaText: boolean;
    viaEmail: boolean;
    skipIfSubmitted: boolean;
    followupTime: string | null;
  }[];
  targets: {
    projectId: string;
    project: string;
    companyId: string;
    company: string;
    leadName: string | null;
    people: {
      userId: string;
      name: string;
    }[];
  }[];
  uncovered: {
    projectId: string;
    project: string;
    companyId: string;
    company: string;
  }[];
  kinds: {
    value: string;
    label: string;
  }[];
  days: {
    value: number;
    short: string;
    label: string;
  }[];
  hours: {
    value: string;
    label: string;
  }[];
  defaults: {
    kind: string;
    days: number[];
    sendTime: string;
    viaText: boolean;
    viaEmail: boolean;
    skipIfSubmitted: boolean;
    followupTime: string | null;
  };
}
/** Turns a request on or pauses it. */
export function setFieldReportRequestEnabled(input: SetFieldReportRequestEnabledInput): Promise<SetFieldReportRequestEnabledOutput> {
  const { id, ...rest } = input;
  return api.post<SetFieldReportRequestEnabledOutput>(`/api/public/field-report-requests/${encodeURIComponent(String(id))}/enabled`, rest).then((data) => _knownEnums(data, {"props":{"sent":{"items":{"props":{"direction":{"enum":["sent","received"]},"status":{"props":{"tone":{"enum":["green","amber","neutral"]}}}}}},"received":{"items":{"props":{"direction":{"enum":["sent","received"]},"status":{"props":{"tone":{"enum":["green","amber","neutral"]}}}}}}}}) as SetFieldReportRequestEnabledOutput);
}

export interface SetJoinRequestsAllowedInput {
  allow: boolean;
}
export interface SetJoinRequestsAllowedOutput {
  company: {
    id: string;
    name: string;
  } | null;
  canManage: boolean;
  isAdmin: boolean;
  allowJoinRequests: boolean;
  joinRequests: {
    id: string;
    name: string;
    detail: string;
  }[];
  members: {
    id: string;
    userId: string;
    name: string;
    email: string;
    jobTitle: string | null;
    role: string;
    roleLabel: string;
    mark: string | null;
    isSelf: boolean;
    seesEverything: boolean;
    scope: "org" | "assigned" | "__unknown__";
    projectsLine: string | null;
    assignedProjectIds: string[];
    permissions: {
      key: string;
      label: string;
      description: string;
      value: boolean;
    }[];
    canEdit: boolean;
    canChangeRole: boolean;
  }[];
  invites: {
    id: string;
    email: string;
    detail: string;
  }[];
  roles: {
    value: string;
    label: string;
  }[];
  jobTitles: string[];
  projects: {
    id: string;
    name: string;
    people: number;
  }[];
}
/** Lets people find the company and ask to join it, or stops that. */
export function setJoinRequestsAllowed(input: SetJoinRequestsAllowedInput): Promise<SetJoinRequestsAllowedOutput> {
  return api.post<SetJoinRequestsAllowedOutput>(`/api/public/company-team/settings`, input).then((data) => _knownEnums(data, {"props":{"members":{"items":{"props":{"scope":{"enum":["org","assigned"]}}}}}}) as SetJoinRequestsAllowedOutput);
}

export interface SetMemberProjectAccessInput {
  id: string;
  projectId: string;
  active: boolean;
}
export interface SetMemberProjectAccessOutput {
  company: {
    id: string;
    name: string;
  } | null;
  canManage: boolean;
  isAdmin: boolean;
  allowJoinRequests: boolean;
  joinRequests: {
    id: string;
    name: string;
    detail: string;
  }[];
  members: {
    id: string;
    userId: string;
    name: string;
    email: string;
    jobTitle: string | null;
    role: string;
    roleLabel: string;
    mark: string | null;
    isSelf: boolean;
    seesEverything: boolean;
    scope: "org" | "assigned" | "__unknown__";
    projectsLine: string | null;
    assignedProjectIds: string[];
    permissions: {
      key: string;
      label: string;
      description: string;
      value: boolean;
    }[];
    canEdit: boolean;
    canChangeRole: boolean;
  }[];
  invites: {
    id: string;
    email: string;
    detail: string;
  }[];
  roles: {
    value: string;
    label: string;
  }[];
  jobTitles: string[];
  projects: {
    id: string;
    name: string;
    people: number;
  }[];
}
/** Puts a team member on a project or takes them off it. */
export function setMemberProjectAccess(input: SetMemberProjectAccessInput): Promise<SetMemberProjectAccessOutput> {
  const { id, ...rest } = input;
  return api.post<SetMemberProjectAccessOutput>(`/api/public/company-team/members/${encodeURIComponent(String(id))}/projects`, rest).then((data) => _knownEnums(data, {"props":{"members":{"items":{"props":{"scope":{"enum":["org","assigned"]}}}}}}) as SetMemberProjectAccessOutput);
}

export interface SetNotificationChoiceInput {
  key: string;
  value: boolean;
}
export interface SetNotificationChoiceOutput {
  profile: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    contact: string;
    timezone: string;
    jobTitle: string | null;
    hourlyRate: number | null;
    isAdmin: boolean;
  };
  choices: {
    contactMethods: {
      value: string;
      label: string;
    }[];
    timezones: {
      value: string;
      label: string;
    }[];
    jobTitles: string[];
    trades: string[];
  };
  company: {
    id: string;
    name: string;
    nameLocked: boolean;
    kind: string;
    code: string;
    street: string;
    city: string;
    state: string;
    zip: string;
    phone: string;
    needsTrade: boolean;
    trade: string | null;
    tradeCustom: string;
    licenseNumber: string;
    insuranceExpires: string | null;
    logoUrl: string | null;
    canEdit: boolean;
  } | null;
  pricing: {
    hourlyRate: number | null;
    markupPercent: number | null;
    minimumCharge: number | null;
    crewSize: number | null;
    workdayHours: number | null;
    crewInputBase: boolean | null;
  } | null;
  notifications: {
    channels: {
      key: string;
      label: string;
      detail: string | null;
      value: boolean;
      locked: boolean;
    }[];
    groups: {
      title: string;
      items: {
        key: string;
        label: string;
        detail: string | null;
        value: boolean;
        locked: boolean;
      }[];
    }[];
  };
  textSignUpUrl: string;
  deletion: {
    removed: string[];
    kept: string;
  };
}
/** Turns one of the caller's own notification switches on or off. */
export function setNotificationChoice(input: SetNotificationChoiceInput): Promise<SetNotificationChoiceOutput> {
  return api.post<SetNotificationChoiceOutput>(`/api/public/account/notifications`, input);
}

export interface SetOrderItemCompletionInput {
  id: string;
  itemId: string;
  completed: boolean;
  completedOn?: string;
}
export interface SetOrderItemCompletionOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Marks one item of an order completed on a given day, or reopens it. Never approves a price or bills. */
export function setOrderItemCompletion(input: SetOrderItemCompletionInput): Promise<SetOrderItemCompletionOutput> {
  const { id, ...rest } = input;
  return api.post<SetOrderItemCompletionOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/item-completion`, rest);
}

export interface SetOrderWorkInput {
  id: string;
  status: "in_progress" | "completed";
  completedOn?: string;
}
export interface SetOrderWorkOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Sets the whole order's work status: in progress, or completed with every unfinished item. Never approves a price or bills. */
export function setOrderWork(input: SetOrderWorkInput): Promise<SetOrderWorkOutput> {
  const { id, ...rest } = input;
  return api.post<SetOrderWorkOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/work`, rest);
}

export interface SetProjectOwnerPriceInput {
  id: string;
  amount: number;
}
export interface SetProjectOwnerPriceOutput {
  project: {
    id: string;
    name: string;
  };
  price: number | null;
  priceNote: string;
  billed: number;
  collected: number;
  billings: {
    id: string;
    number: string | null;
    billed: number;
    collected: number;
    billedAt: string;
    collectedAt: string | null;
    notes: string | null;
    fullyCollected: boolean;
  }[];
  url: string;
}
/** Sets what the property owner pays the General Contractor on this project. */
export function setProjectOwnerPrice(input: SetProjectOwnerPriceInput): Promise<SetProjectOwnerPriceOutput> {
  const { id, ...rest } = input;
  return api.put<SetProjectOwnerPriceOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/owner`, rest);
}

export interface SetProposalStatusInput {
  id: string;
  status: "sent" | "accepted" | "declined";
}
export interface SetProposalStatusOutput {
  id: string;
  number: string;
  status: string;
  statusLabel: string;
  title: string;
  items: number;
  client: string;
  schedule: string | null;
  total: number;
  next: {
    status: string;
    label: string;
  } | null;
}
/** Moves one of the caller's company's quotes on: a draft to sent, a sent quote to accepted or declined. */
export function setProposalStatus(input: SetProposalStatusInput): Promise<SetProposalStatusOutput> {
  const { id, ...rest } = input;
  return api.post<SetProposalStatusOutput>(`/api/public/proposals/${encodeURIComponent(String(id))}/status`, rest);
}

export interface SetReminderCompletedInput {
  id: string;
  completed: boolean;
}
export interface SetReminderCompletedOutput {
  reminders: {
    id: string;
    title: string;
    dueAt: string;
    project: string | null;
  }[];
  projects: {
    id: string;
    name: string;
  }[];
  canAdd: boolean;
}
/** Ticks one of the caller's reminders off, or puts it back. */
export function setReminderCompleted(input: SetReminderCompletedInput): Promise<SetReminderCompletedOutput> {
  const { id, ...rest } = input;
  return api.post<SetReminderCompletedOutput>(`/api/public/reminders/${encodeURIComponent(String(id))}/completed`, rest);
}

export interface SortFieldReportInput {
  id: string;
  text: string;
}
export interface SortFieldReportOutput {
  report: {
    id: string;
    projectId: string;
    projectName: string;
    date: string;
    number: string;
    crew: string;
    reviewer: string;
    status: string;
    stats: {
      value: string;
      label: string;
    }[];
    draft: {
      text: string;
      kinds: {
        key: string;
        label: string;
      }[];
      hasVoiceNote: boolean;
      transcript?: string | null;
      submitBlocker: string | null;
      catalogs?: {
        id: string;
        name: string;
      }[];
    } | null;
    canReview: boolean;
    items: {
      id: string;
      kind: string;
      kindLabel: string;
      description: string;
      status: string;
      statusLabel: string;
      meta: string | null;
      location: string | null;
      quantity: number | null;
      unit: string | null;
      product: string | null;
      holdReason: string | null;
      canDecide: boolean;
      canRemove: boolean;
      orderId: string | null;
      purchaseOrderId: string | null;
      convert?: {
        kind: string;
        label: string;
      };
      materialOrder?: {
        status: string;
        supplier: string;
      };
      receipt?: {
        canConfirm: boolean;
        unit: string;
        quantity: number | null;
        at: string | null;
        suggested: number | null;
      };
      request?: {
        kind: string;
        count: number;
        lengthFt: number | null;
        packageName: string | null;
        packageSize: number | null;
        unit: string;
        note: string | null;
      };
    }[];
    lanes: {
      key: string;
      title: string;
      description: string;
      items: {
        id: string;
        kind: string;
        kindLabel: string;
        description: string;
        status: string;
        statusLabel: string;
        meta: string | null;
        location: string | null;
        quantity: number | null;
        unit: string | null;
        product: string | null;
        holdReason: string | null;
        canDecide: boolean;
        canRemove: boolean;
        orderId: string | null;
        purchaseOrderId: string | null;
        convert?: {
          kind: string;
          label: string;
        };
        materialOrder?: {
          status: string;
          supplier: string;
        };
        receipt?: {
          canConfirm: boolean;
          unit: string;
          quantity: number | null;
          at: string | null;
          suggested: number | null;
        };
        request?: {
          kind: string;
          count: number;
          lengthFt: number | null;
          packageName: string | null;
          packageSize: number | null;
          unit: string;
          note: string | null;
        };
      }[];
    }[];
    source: {
      text: string | null;
      transcript: string | null;
      hasVoiceNote: boolean;
    } | null;
    photos: {
      id: string;
      url: string;
      caption: string | null;
      canRemove?: boolean;
    }[];
    summary: {
      released: number;
      total: number;
      note: string;
    };
    url: string;
  };
  added: number;
  message: string;
}
/** Saves the written update and has the website's sorter turn it into draft items, replacing earlier automatic ones. */
export function sortFieldReport(input: SortFieldReportInput): Promise<SortFieldReportOutput> {
  const { id, ...rest } = input;
  return api.post<SortFieldReportOutput>(`/api/public/field-reports/${encodeURIComponent(String(id))}/sort`, rest);
}

export interface StartFieldReportInput {
  id: string;
  today: string;
}
export interface StartFieldReportOutput {
  id: string;
}
/** Opens today's own draft Field Report, starting it when the reporting company has none yet. */
export function startFieldReport(input: StartFieldReportInput): Promise<StartFieldReportOutput> {
  const { id, ...rest } = input;
  return api.post<StartFieldReportOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/field-reports`, rest);
}

export interface StartOrderDraftInput {
  id: string;
  text: string;
}
export interface StartOrderDraftOutput {
  draftId: string;
}
/** Hands a described change to the AI scope reader; the draft is then watched with getOrderDraft. */
export function startOrderDraft(input: StartOrderDraftInput): Promise<StartOrderDraftOutput> {
  const { id, ...rest } = input;
  return api.post<StartOrderDraftOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/order-drafts`, rest);
}

export interface SubmitFieldReportInput {
  id: string;
  text: string;
}
export interface SubmitFieldReportOutput {
  id: string;
  projectId: string;
  projectName: string;
  date: string;
  number: string;
  crew: string;
  reviewer: string;
  status: string;
  stats: {
    value: string;
    label: string;
  }[];
  draft: {
    text: string;
    kinds: {
      key: string;
      label: string;
    }[];
    hasVoiceNote: boolean;
    transcript?: string | null;
    submitBlocker: string | null;
    catalogs?: {
      id: string;
      name: string;
    }[];
  } | null;
  canReview: boolean;
  items: {
    id: string;
    kind: string;
    kindLabel: string;
    description: string;
    status: string;
    statusLabel: string;
    meta: string | null;
    location: string | null;
    quantity: number | null;
    unit: string | null;
    product: string | null;
    holdReason: string | null;
    canDecide: boolean;
    canRemove: boolean;
    orderId: string | null;
    purchaseOrderId: string | null;
    convert?: {
      kind: string;
      label: string;
    };
    materialOrder?: {
      status: string;
      supplier: string;
    };
    receipt?: {
      canConfirm: boolean;
      unit: string;
      quantity: number | null;
      at: string | null;
      suggested: number | null;
    };
    request?: {
      kind: string;
      count: number;
      lengthFt: number | null;
      packageName: string | null;
      packageSize: number | null;
      unit: string;
      note: string | null;
    };
  }[];
  lanes: {
    key: string;
    title: string;
    description: string;
    items: {
      id: string;
      kind: string;
      kindLabel: string;
      description: string;
      status: string;
      statusLabel: string;
      meta: string | null;
      location: string | null;
      quantity: number | null;
      unit: string | null;
      product: string | null;
      holdReason: string | null;
      canDecide: boolean;
      canRemove: boolean;
      orderId: string | null;
      purchaseOrderId: string | null;
      convert?: {
        kind: string;
        label: string;
      };
      materialOrder?: {
        status: string;
        supplier: string;
      };
      receipt?: {
        canConfirm: boolean;
        unit: string;
        quantity: number | null;
        at: string | null;
        suggested: number | null;
      };
      request?: {
        kind: string;
        count: number;
        lengthFt: number | null;
        packageName: string | null;
        packageSize: number | null;
        unit: string;
        note: string | null;
      };
    }[];
  }[];
  source: {
    text: string | null;
    transcript: string | null;
    hasVoiceNote: boolean;
  } | null;
  photos: {
    id: string;
    url: string;
    caption: string | null;
    canRemove?: boolean;
  }[];
  summary: {
    released: number;
    total: number;
    note: string;
  };
  url: string;
}
/** Submits the reporting company's draft for review through the website's own submission. */
export function submitFieldReport(input: SubmitFieldReportInput): Promise<SubmitFieldReportOutput> {
  const { id, ...rest } = input;
  return api.post<SubmitFieldReportOutput>(`/api/public/field-reports/${encodeURIComponent(String(id))}/submit`, rest);
}

export interface SubmitInvoiceInput {
  id: string;
  attachPdf: boolean;
  fullScope?: boolean;
}
export interface SubmitInvoiceOutput {
  id: string;
  number: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  toCompany: string | null;
  sentByMe: boolean;
  receivedByMe: boolean;
  total: number;
  subtotal: number | null;
  retainage: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  submittedAt: string | null;
  approvedAt?: string | null;
  notes: string | null;
  rejectionReason: string | null;
  voidReason: string | null;
  paymentSent: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  paymentReceived: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  lines: {
    id: string;
    description: string;
    amount: number;
    note: string | null;
    rejectionReason: string | null;
  }[];
  history: {
    id: string;
    label: string;
    at: string | null;
    company: string | null;
    payment: {
      date: string | null;
      method: string | null;
      reference: string | null;
      note: string | null;
    };
    reason: string | null;
  }[];
  documentUrl: string | null;
  actions: {
    canApprove: boolean;
    canReject: boolean;
    canRecordSent: boolean;
    canConfirmReceived: boolean;
    canRemoveSent: boolean;
    canRemoveReceived: boolean;
    canRejectLines?: boolean;
    canSubmit?: boolean;
    canEdit?: boolean;
    canDelete?: boolean;
    canRevise?: boolean;
    canVoid?: boolean;
    canEditSchedule?: boolean;
    canReviseSchedule?: boolean;
  };
  url: string;
}
/** Sends the company's own draft invoice for approval, with or without a PDF copy on the notification. */
export function submitInvoice(input: SubmitInvoiceInput): Promise<SubmitInvoiceOutput> {
  const { id, ...rest } = input;
  return api.post<SubmitInvoiceOutput>(`/api/public/invoices/${encodeURIComponent(String(id))}/submit`, rest);
}

export interface TransferCompanyAdminInput {
  id: string;
}
export interface TransferCompanyAdminOutput {
  company: {
    id: string;
    name: string;
  } | null;
  canManage: boolean;
  isAdmin: boolean;
  allowJoinRequests: boolean;
  joinRequests: {
    id: string;
    name: string;
    detail: string;
  }[];
  members: {
    id: string;
    userId: string;
    name: string;
    email: string;
    jobTitle: string | null;
    role: string;
    roleLabel: string;
    mark: string | null;
    isSelf: boolean;
    seesEverything: boolean;
    scope: "org" | "assigned" | "__unknown__";
    projectsLine: string | null;
    assignedProjectIds: string[];
    permissions: {
      key: string;
      label: string;
      description: string;
      value: boolean;
    }[];
    canEdit: boolean;
    canChangeRole: boolean;
  }[];
  invites: {
    id: string;
    email: string;
    detail: string;
  }[];
  roles: {
    value: string;
    label: string;
  }[];
  jobTitles: string[];
  projects: {
    id: string;
    name: string;
    people: number;
  }[];
}
/** Makes another team member the company admin; the caller stops being one. */
export function transferCompanyAdmin(input: TransferCompanyAdminInput): Promise<TransferCompanyAdminOutput> {
  const { id, ...rest } = input;
  return api.post<TransferCompanyAdminOutput>(`/api/public/company-team/members/${encodeURIComponent(String(id))}/admin`, rest).then((data) => _knownEnums(data, {"props":{"members":{"items":{"props":{"scope":{"enum":["org","assigned"]}}}}}}) as TransferCompanyAdminOutput);
}

export interface UnregisterPushDeviceInput {
  token: string;
}
export interface UnregisterPushDeviceOutput {
  removed: boolean;
}
/** Stops push alerts to one of the caller's own phones, as on sign-out. */
export function unregisterPushDevice(input: UnregisterPushDeviceInput): Promise<UnregisterPushDeviceOutput> {
  return api.post<UnregisterPushDeviceOutput>(`/api/public/push-devices/remove`, input);
}

export interface UpdateCompanyMemberInput {
  id: string;
  role?: string;
  jobTitle?: string;
  scope?: "org" | "assigned";
  permissions?: {
    [k: string]: boolean | undefined;
  };
}
export interface UpdateCompanyMemberOutput {
  company: {
    id: string;
    name: string;
  } | null;
  canManage: boolean;
  isAdmin: boolean;
  allowJoinRequests: boolean;
  joinRequests: {
    id: string;
    name: string;
    detail: string;
  }[];
  members: {
    id: string;
    userId: string;
    name: string;
    email: string;
    jobTitle: string | null;
    role: string;
    roleLabel: string;
    mark: string | null;
    isSelf: boolean;
    seesEverything: boolean;
    scope: "org" | "assigned" | "__unknown__";
    projectsLine: string | null;
    assignedProjectIds: string[];
    permissions: {
      key: string;
      label: string;
      description: string;
      value: boolean;
    }[];
    canEdit: boolean;
    canChangeRole: boolean;
  }[];
  invites: {
    id: string;
    email: string;
    detail: string;
  }[];
  roles: {
    value: string;
    label: string;
  }[];
  jobTitles: string[];
  projects: {
    id: string;
    name: string;
    people: number;
  }[];
}
/** Changes one team member's role, job title, project access or permissions; only the fields sent change. */
export function updateCompanyMember(input: UpdateCompanyMemberInput): Promise<UpdateCompanyMemberOutput> {
  const { id, ...rest } = input;
  return api.post<UpdateCompanyMemberOutput>(`/api/public/company-team/members/${encodeURIComponent(String(id))}`, rest).then((data) => _knownEnums(data, {"props":{"members":{"items":{"props":{"scope":{"enum":["org","assigned"]}}}}}}) as UpdateCompanyMemberOutput);
}

export interface UpdateCompanyPricingInput {
  hourlyRate: number | null;
  markupPercent: number | null;
  minimumCharge: number | null;
  crewSize: number | null;
  workdayHours: number | null;
  crewInputBase?: boolean;
}
export interface UpdateCompanyPricingOutput {
  profile: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    contact: string;
    timezone: string;
    jobTitle: string | null;
    hourlyRate: number | null;
    isAdmin: boolean;
  };
  choices: {
    contactMethods: {
      value: string;
      label: string;
    }[];
    timezones: {
      value: string;
      label: string;
    }[];
    jobTitles: string[];
    trades: string[];
  };
  company: {
    id: string;
    name: string;
    nameLocked: boolean;
    kind: string;
    code: string;
    street: string;
    city: string;
    state: string;
    zip: string;
    phone: string;
    needsTrade: boolean;
    trade: string | null;
    tradeCustom: string;
    licenseNumber: string;
    insuranceExpires: string | null;
    logoUrl: string | null;
    canEdit: boolean;
  } | null;
  pricing: {
    hourlyRate: number | null;
    markupPercent: number | null;
    minimumCharge: number | null;
    crewSize: number | null;
    workdayHours: number | null;
    crewInputBase: boolean | null;
  } | null;
  notifications: {
    channels: {
      key: string;
      label: string;
      detail: string | null;
      value: boolean;
      locked: boolean;
    }[];
    groups: {
      title: string;
      items: {
        key: string;
        label: string;
        detail: string | null;
        value: boolean;
        locked: boolean;
      }[];
    }[];
  };
  textSignUpUrl: string;
  deletion: {
    removed: string[];
    kept: string;
  };
}
/** Saves the company's pricing defaults that pre-fill change orders and estimates. */
export function updateCompanyPricing(input: UpdateCompanyPricingInput): Promise<UpdateCompanyPricingOutput> {
  return api.post<UpdateCompanyPricingOutput>(`/api/public/account/pricing`, input);
}

export interface UpdateFieldReportMaterialInput {
  id: string;
  count: number;
  lengthFt?: number;
  note?: string;
  location?: string;
}
export interface UpdateFieldReportMaterialOutput {
  id: string;
  projectId: string;
  projectName: string;
  date: string;
  number: string;
  crew: string;
  reviewer: string;
  status: string;
  stats: {
    value: string;
    label: string;
  }[];
  draft: {
    text: string;
    kinds: {
      key: string;
      label: string;
    }[];
    hasVoiceNote: boolean;
    transcript?: string | null;
    submitBlocker: string | null;
    catalogs?: {
      id: string;
      name: string;
    }[];
  } | null;
  canReview: boolean;
  items: {
    id: string;
    kind: string;
    kindLabel: string;
    description: string;
    status: string;
    statusLabel: string;
    meta: string | null;
    location: string | null;
    quantity: number | null;
    unit: string | null;
    product: string | null;
    holdReason: string | null;
    canDecide: boolean;
    canRemove: boolean;
    orderId: string | null;
    purchaseOrderId: string | null;
    convert?: {
      kind: string;
      label: string;
    };
    materialOrder?: {
      status: string;
      supplier: string;
    };
    receipt?: {
      canConfirm: boolean;
      unit: string;
      quantity: number | null;
      at: string | null;
      suggested: number | null;
    };
    request?: {
      kind: string;
      count: number;
      lengthFt: number | null;
      packageName: string | null;
      packageSize: number | null;
      unit: string;
      note: string | null;
    };
  }[];
  lanes: {
    key: string;
    title: string;
    description: string;
    items: {
      id: string;
      kind: string;
      kindLabel: string;
      description: string;
      status: string;
      statusLabel: string;
      meta: string | null;
      location: string | null;
      quantity: number | null;
      unit: string | null;
      product: string | null;
      holdReason: string | null;
      canDecide: boolean;
      canRemove: boolean;
      orderId: string | null;
      purchaseOrderId: string | null;
      convert?: {
        kind: string;
        label: string;
      };
      materialOrder?: {
        status: string;
        supplier: string;
      };
      receipt?: {
        canConfirm: boolean;
        unit: string;
        quantity: number | null;
        at: string | null;
        suggested: number | null;
      };
      request?: {
        kind: string;
        count: number;
        lengthFt: number | null;
        packageName: string | null;
        packageSize: number | null;
        unit: string;
        note: string | null;
      };
    }[];
  }[];
  source: {
    text: string | null;
    transcript: string | null;
    hasVoiceNote: boolean;
  } | null;
  photos: {
    id: string;
    url: string;
    caption: string | null;
    canRemove?: boolean;
  }[];
  summary: {
    released: number;
    total: number;
    note: string;
  };
  url: string;
}
/** Changes the quantity, note and place of an exact material request on the reporting company's own draft. */
export function updateFieldReportMaterial(input: UpdateFieldReportMaterialInput): Promise<UpdateFieldReportMaterialOutput> {
  const { id, ...rest } = input;
  return api.patch<UpdateFieldReportMaterialOutput>(`/api/public/field-report-items/${encodeURIComponent(String(id))}`, rest);
}

export interface UpdateMyCompanyInput {
  name: string;
  street: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  trade: string | null;
  tradeCustom: string;
  licenseNumber: string;
  insuranceExpires: string | null;
}
export interface UpdateMyCompanyOutput {
  profile: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    contact: string;
    timezone: string;
    jobTitle: string | null;
    hourlyRate: number | null;
    isAdmin: boolean;
  };
  choices: {
    contactMethods: {
      value: string;
      label: string;
    }[];
    timezones: {
      value: string;
      label: string;
    }[];
    jobTitles: string[];
    trades: string[];
  };
  company: {
    id: string;
    name: string;
    nameLocked: boolean;
    kind: string;
    code: string;
    street: string;
    city: string;
    state: string;
    zip: string;
    phone: string;
    needsTrade: boolean;
    trade: string | null;
    tradeCustom: string;
    licenseNumber: string;
    insuranceExpires: string | null;
    logoUrl: string | null;
    canEdit: boolean;
  } | null;
  pricing: {
    hourlyRate: number | null;
    markupPercent: number | null;
    minimumCharge: number | null;
    crewSize: number | null;
    workdayHours: number | null;
    crewInputBase: boolean | null;
  } | null;
  notifications: {
    channels: {
      key: string;
      label: string;
      detail: string | null;
      value: boolean;
      locked: boolean;
    }[];
    groups: {
      title: string;
      items: {
        key: string;
        label: string;
        detail: string | null;
        value: boolean;
        locked: boolean;
      }[];
    }[];
  };
  textSignUpUrl: string;
  deletion: {
    removed: string[];
    kept: string;
  };
}
/** Saves the caller's company details; the name stays as it is while the company is active on projects. */
export function updateMyCompany(input: UpdateMyCompanyInput): Promise<UpdateMyCompanyOutput> {
  return api.post<UpdateMyCompanyOutput>(`/api/public/account/company`, input);
}

export interface UpdateMyProfileInput {
  firstName: string;
  lastName: string;
  phone: string;
  contact: string;
  timezone: string;
  jobTitle: string | null;
  hourlyRate: number | null;
}
export interface UpdateMyProfileOutput {
  profile: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    contact: string;
    timezone: string;
    jobTitle: string | null;
    hourlyRate: number | null;
    isAdmin: boolean;
  };
  choices: {
    contactMethods: {
      value: string;
      label: string;
    }[];
    timezones: {
      value: string;
      label: string;
    }[];
    jobTitles: string[];
    trades: string[];
  };
  company: {
    id: string;
    name: string;
    nameLocked: boolean;
    kind: string;
    code: string;
    street: string;
    city: string;
    state: string;
    zip: string;
    phone: string;
    needsTrade: boolean;
    trade: string | null;
    tradeCustom: string;
    licenseNumber: string;
    insuranceExpires: string | null;
    logoUrl: string | null;
    canEdit: boolean;
  } | null;
  pricing: {
    hourlyRate: number | null;
    markupPercent: number | null;
    minimumCharge: number | null;
    crewSize: number | null;
    workdayHours: number | null;
    crewInputBase: boolean | null;
  } | null;
  notifications: {
    channels: {
      key: string;
      label: string;
      detail: string | null;
      value: boolean;
      locked: boolean;
    }[];
    groups: {
      title: string;
      items: {
        key: string;
        label: string;
        detail: string | null;
        value: boolean;
        locked: boolean;
      }[];
    }[];
  };
  textSignUpUrl: string;
  deletion: {
    removed: string[];
    kept: string;
  };
}
/** Saves the caller's own name, phone, contact preference, time zone, job title and default hourly rate. */
export function updateMyProfile(input: UpdateMyProfileInput): Promise<UpdateMyProfileOutput> {
  return api.post<UpdateMyProfileOutput>(`/api/public/account/profile`, input);
}

export interface UpdateOrderEquipmentInput {
  id: string;
  rowId: string;
  description: string;
  duration?: string;
  cost: number;
  markupPercent?: number;
}
export interface UpdateOrderEquipmentOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Changes equipment the caller's company added to an order. */
export function updateOrderEquipment(input: UpdateOrderEquipmentInput): Promise<UpdateOrderEquipmentOutput> {
  const { id, rowId, ...rest } = input;
  return api.patch<UpdateOrderEquipmentOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/equipment/${encodeURIComponent(String(rowId))}`, rest);
}

export interface UpdateOrderLaborInput {
  id: string;
  entryId: string;
  mode: "hourly" | "lump_sum";
  date: string;
  hours?: number;
  workers?: number;
  days?: number;
  hoursPerDay?: number;
  rate?: number;
  flat?: number;
  markupPercent?: number;
}
export interface UpdateOrderLaborOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Changes one of the caller's company's own billable entries while it is not locked or invoiced. */
export function updateOrderLabor(input: UpdateOrderLaborInput): Promise<UpdateOrderLaborOutput> {
  const { id, entryId, ...rest } = input;
  return api.patch<UpdateOrderLaborOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/labor/${encodeURIComponent(String(entryId))}`, rest);
}

export interface UpdateOrderMaterialInput {
  id: string;
  rowId: string;
  description: string;
  quantity: number;
  unitCost?: number;
  markupPercent?: number;
}
export interface UpdateOrderMaterialOutput {
  id: string;
  number: string | null;
  title: string;
  kind: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  submittedAt: string | null;
  pricing: string | null;
  reason: string | null;
  reasonNote: string | null;
  location: string | null;
  amount: number | null;
  amountLabel: string | null;
  sentBackNote: string | null;
  items: {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    decision: string | null;
    rejectionReason: string | null;
    review?: string | null;
    amount?: number | null;
    hours?: number | null;
    completedOn?: string | null;
  }[];
  review: {
    canApprove: boolean;
    approveLabel: string;
    asksOwnerBilling: boolean;
    canSendBack: boolean;
    sendBackLabel: string;
    note: string | null;
  };
  crewReview?: {
    submissionId: string;
    crewName: string;
    versionLabel: string;
    total: number;
    entries: {
      id: string;
      itemName: string;
      date: string | null;
      detail: string;
      amount: number;
    }[];
  } | null;
  forward?: {
    canSend: boolean;
    label: string;
    toCompany: string | null;
    note: string | null;
  } | null;
  send?: {
    kind: string;
    canSend: boolean;
    label: string;
    toCompany: string | null;
    amount: number | null;
    confirm: string;
    note: string | null;
  } | null;
  recall?: {
    label: string;
    confirm: string;
  } | null;
  outside?: {
    summary: string;
    rows: {
      type: string;
      label: string;
      status: string;
      detail: string;
      rejectionNote: string | null;
      email: string | null;
      link: string | null;
      sendLabel: string;
      sendTitle: string;
      sendNote: string;
    }[];
  } | null;
  addItems?: string | null;
  trail?: {
    reached: number;
    pending: boolean;
    closed: boolean;
    label: string;
    tone: string;
  } | null;
  toCompany?: string | null;
  createdAt?: string | null;
  sheet?: {
    totalLabel: string;
    total: number | null;
    cost: number | null;
    billing: string | null;
    maximum: number | null;
    work: {
      label: string;
      startedOn: string | null;
      finishBy: string | null;
      completedOn: string | null;
      step?: number;
    };
    itemsCompleted: number;
    materialsBy: string;
    materials: {
      id: string;
      description: string;
      quantity: string;
    }[];
    equipmentBy: string;
    equipment: {
      id: string;
      description: string;
      note: string | null;
    }[];
    team: {
      id: string;
      name: string;
      role: string;
      status: string;
    }[];
    history: {
      id: string;
      at: string;
      by: string;
      text: string;
      detail: string | null;
      amount: number | null;
    }[];
  } | null;
  priceEntry?: {
    items: {
      id: string;
      total: number;
      entries: {
        id: string;
        date: string | null;
        mode: string;
        detail: string;
        amount: number;
        hours: number | null;
        workers: number | null;
        days: number | null;
        hoursPerDay: number | null;
        rate: number | null;
        flat: number | null;
        markupPercent: number;
        review: string | null;
        canEdit: boolean;
        lockNote: string | null;
      }[];
      canAdd: boolean;
      addLabel: string;
      note: string | null;
      canComplete: boolean;
      canReopen: boolean;
      completeNote: string | null;
    }[];
    labor: {
      rate: number | null;
      markupPercent: number | null;
      startsFlat: boolean;
      asksMarkup: boolean;
    };
    maximum: {
      amount: number;
      used: number;
      remaining: number;
    } | null;
    materials: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      units: string[];
      rows: {
        id: string;
        description: string;
        quantity: number;
        unit: string;
        unitCost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
      }[];
    };
    equipment: {
      canAdd: boolean;
      asksMarkup: boolean;
      note: string | null;
      suggestions: string[];
      rows: {
        id: string;
        description: string;
        duration: string | null;
        cost: number | null;
        markupPercent: number | null;
        amount: number | null;
        canEdit: boolean;
        canRemove?: boolean;
      }[];
    };
    work: {
      canStart: boolean;
      canComplete: boolean;
      canReopen: boolean;
      completeLabel: string;
      confirm: string;
      asksDate: boolean;
      note: string | null;
    };
  } | null;
  url: string;
}
/** Changes a material the caller's company added to an order. */
export function updateOrderMaterial(input: UpdateOrderMaterialInput): Promise<UpdateOrderMaterialOutput> {
  const { id, rowId, ...rest } = input;
  return api.patch<UpdateOrderMaterialOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/materials/${encodeURIComponent(String(rowId))}`, rest);
}

export interface UpdateProjectOwnerBillingInput {
  id: string;
  collected?: number;
  today: string;
}
export interface UpdateProjectOwnerBillingOutput {
  project: {
    id: string;
    name: string;
  };
  price: number | null;
  priceNote: string;
  billed: number;
  collected: number;
  billings: {
    id: string;
    number: string | null;
    billed: number;
    collected: number;
    billedAt: string;
    collectedAt: string | null;
    notes: string | null;
    fullyCollected: boolean;
  }[];
  url: string;
}
/** Changes what was collected on an owner billing, or marks all of it collected today. */
export function updateProjectOwnerBilling(input: UpdateProjectOwnerBillingInput): Promise<UpdateProjectOwnerBillingOutput> {
  const { id, ...rest } = input;
  return api.patch<UpdateProjectOwnerBillingOutput>(`/api/public/owner-billings/${encodeURIComponent(String(id))}`, rest);
}

export interface UpdateProposalInput {
  /**
   * @minItems 1
   * @maxItems 60
   */
  orderIds: string[];
  title: string;
  intro: string;
  validityDays: number;
  paymentTerms: string;
  markupPercent: number;
  taxPercent: number;
  recipientId?: string;
  clientName: string;
  clientCompany: string;
  clientEmail: string;
  clientPhone: string;
  clientAddress: string;
  siteAddress: string;
  scopeNotes: string;
  exclusions: string;
  termsText: string;
  depositNote: string;
  scopeType: "labor_only" | "labor_materials" | "labor_materials_equipment";
  showNumbers: boolean;
  /**
   * @maxItems 20
   */
  milestones: {
    label: string;
    due?: string;
    basis: "percent" | "amount";
    percent: number;
    amount: number;
  }[];
  id: string;
}
export interface UpdateProposalOutput {
  id: string;
  number: string;
  status: string;
  statusLabel: string;
  title: string;
  items: number;
  client: string;
  schedule: string | null;
  total: number;
  next: {
    status: string;
    label: string;
  } | null;
}
/** Saves changes to one of the caller's company's quotes: cover, client, terms, bundled work orders and payment schedule. */
export function updateProposal(input: UpdateProposalInput): Promise<UpdateProposalOutput> {
  const { id, ...rest } = input;
  return api.put<UpdateProposalOutput>(`/api/public/proposals/${encodeURIComponent(String(id))}`, rest);
}

export interface UpdatePurchaseOrderInput {
  id: string;
  supplierId: string;
  deliveryDay?: string;
  notes?: string;
  taxPercent?: number;
  pack?: {
    estimateId: string;
    name: string;
  };
  packModified?: boolean;
  /**
   * @maxItems 500
   */
  lines: {
    key: string;
    catalogItemId?: string;
    estimateItemId?: string;
    lineId?: string;
    byPackage?: boolean;
    count: number;
    lengthFt?: number;
    note?: string;
  }[];
}
export interface UpdatePurchaseOrderOutput {
  id: string;
  number: string;
  message: string;
  sent: boolean;
}
/** Saves an edited draft purchase order (items, delivery day, notes, tax) through the website's own save. */
export function updatePurchaseOrder(input: UpdatePurchaseOrderInput): Promise<UpdatePurchaseOrderOutput> {
  const { id, ...rest } = input;
  return api.put<UpdatePurchaseOrderOutput>(`/api/public/purchase-orders/${encodeURIComponent(String(id))}/edit`, rest);
}

export interface ViewProjectDraftInput {
  draft: {
    basics: {
      name: string;
      address: string;
      city: string;
      state: string;
      zip: string;
      startDate: string | null;
    };
    /**
     * @maxItems 30
     */
    team: {
      key: string;
      orgId: string | null;
      companyName: string;
      contactName: string;
      contactEmail: string;
      role: "General Contractor" | "Subcontractor" | "Crew" | "Supplier";
      trade: string | null;
      tradeCustom: string;
    }[];
    selfPerform: boolean;
    mode: "fixed" | "tm";
    building: {
      materialResponsibility: "GC" | "TC" | "SPLIT";
      buildingType: string;
      stories: number;
      foundationType: "Slab" | "Crawl Space" | "Basement" | "";
      basementType: "Walkout" | "Garden Level" | "Standard" | null;
      basementFinish: "Finished" | "Unfinished" | "Partially Finished" | null;
      garageType: "Attached" | "Detached" | "None";
      sidingIncluded: boolean;
      /**
       * @maxItems 10
       */
      sidingMaterials: string[];
      totalSqft: number | null;
    };
    buildingType: "custom_home" | "track_home" | "townhome" | "apartments_mf" | "hotel" | "senior_living" | null;
    otherLabel: string | null;
    answers: {
      [k: string]:
        | string
        | number
        | boolean
        | null
        | {
            enabled: boolean;
            percent?: number | "";
            /**
             * @maxItems 120
             */
            floors?: string[];
            subtype?: string;
          }
        | undefined;
    };
    scopeBoundaries: {
      building_scope:
        "complete" | "shell_only" | "interior_only" | "addition_vertical" | "addition_horizontal" | "specific";
      exterior_walls: "self" | "by_others_concrete" | "by_others_cmu" | "by_others_tilt" | "by_others_steel" | "na";
      interior_partitions: "full" | "partial" | "none";
      roof_structure: "trusses" | "rafters" | "steel_joist" | "by_others";
      roof_covering: boolean;
      /**
       * @maxItems 4
       */
      envelope_layers: ("sheathing" | "wrb" | "insulation" | "siding")[];
      mep_backout: boolean;
      ground_floor: "framed_self" | "slab_by_others" | "podium_by_others" | "na";
      upper_floors: "framed_self" | "ijoist_self" | "steel_by_others" | "concrete_by_others" | "na";
      stair_framing: boolean;
      /**
       * @maxItems 99
       */
      framed_floors: number[] | null;
    } | null;
  };
  change?:
    | {
        type: "building";
        slug: "custom_home" | "track_home" | "townhome" | "apartments_mf" | "hotel" | "senior_living" | null;
        other: string | null;
      }
    | {
        type: "boundary";
        key: string;
        value: string | boolean | number;
      };
}
export interface ViewProjectDraftOutput {
  blocked: string | null;
  creator: {
    company: string;
    role: string | null;
  };
  steps: {
    id: string;
    label: string;
    description: string;
    problem: string | null;
  }[];
  team: {
    upstream: {
      title: string;
      roles: ("General Contractor" | "Subcontractor" | "Crew" | "Supplier" | "__unknown__")[];
      required: boolean;
      missing: string | null;
    } | null;
    downstream: {
      title: string;
      roles: ("General Contractor" | "Subcontractor" | "Crew" | "Supplier" | "__unknown__")[];
      required: boolean;
      missing: string | null;
    } | null;
    selfPerformLabel: string | null;
    otherRoles: ("General Contractor" | "Subcontractor" | "Crew" | "Supplier" | "__unknown__")[];
    trades: string[];
  };
  choices: {
    states: string[];
    modes: {
      value: string;
      label: string;
      hint: string | null;
    }[];
    buildingTypes: {
      value: string;
      label: string;
      hint: string | null;
    }[];
    otherGroups: {
      label: string;
      options: string[];
    }[];
    sidingMaterials: string[];
    materials: {
      value: string;
      label: string;
      hint: string | null;
    }[];
    equipment: {
      value: string;
      label: string;
      hint: string | null;
    }[];
  };
  buildingInfo: {
    title: string;
    description: string;
    askMaterials: boolean;
  };
  contracts: {
    title: string;
    description: string;
    fields: {
      key: string;
      title: string;
      label: string;
      optional: boolean;
    }[];
  } | null;
  buildingType: string | null;
  otherLabel: string | null;
  answers: {
    [k: string]:
      | string
      | number
      | boolean
      | null
      | {
          enabled: boolean;
          percent?: number | "";
          /**
           * @maxItems 120
           */
          floors?: string[];
          subtype?: string;
        }
      | undefined;
  };
  scopeBoundaries: {
    building_scope:
      | "complete"
      | "shell_only"
      | "interior_only"
      | "addition_vertical"
      | "addition_horizontal"
      | "specific"
      | "__unknown__";
    exterior_walls:
      "self" | "by_others_concrete" | "by_others_cmu" | "by_others_tilt" | "by_others_steel" | "na" | "__unknown__";
    interior_partitions: "full" | "partial" | "none" | "__unknown__";
    roof_structure: "trusses" | "rafters" | "steel_joist" | "by_others" | "__unknown__";
    roof_covering: boolean;
    /**
     * @maxItems 4
     */
    envelope_layers: ("sheathing" | "wrb" | "insulation" | "siding" | "__unknown__")[];
    mep_backout: boolean;
    ground_floor: "framed_self" | "slab_by_others" | "podium_by_others" | "na" | "__unknown__";
    upper_floors: "framed_self" | "ijoist_self" | "steel_by_others" | "concrete_by_others" | "na" | "__unknown__";
    stair_framing: boolean;
    /**
     * @maxItems 99
     */
    framed_floors: number[] | null;
  };
  scope: {
    boundaries: {
      key: string;
      title: string;
      subtitle: string | null;
      many: boolean;
      options: {
        value: string;
        label: string;
        hint: string | null;
        selected: boolean;
      }[];
    }[];
    groups: {
      key: string;
      label: string;
      progress: string;
      questions: {
        id: string;
        key: string;
        label: string;
        input: "yes_no" | "number" | "dropdown" | "yes_no_percent" | "yes_no_floors" | "yes_no_subtype" | "__unknown__";
        options: string[];
        floors: string[];
        gate: boolean;
      }[];
    }[];
    schedules: {
      title: string;
      summary: string;
      warnings: {
        message: string;
        hard: boolean;
      }[];
      groups: {
        title: string;
        lines: {
          description: string;
          percent: string;
          amount: string | null;
        }[];
      }[];
      byOthers: {
        description: string;
        reason: string | null;
      }[];
    }[];
  } | null;
  review: {
    title: string;
    note: string | null;
    rows: {
      label: string;
      value: string;
    }[];
  }[];
  createLabel: string;
}
/** The New Project steps, choices, scope questions and Schedule of Values preview for a draft. Saves nothing. */
export function viewProjectDraft(input: ViewProjectDraftInput): Promise<ViewProjectDraftOutput> {
  return api.post<ViewProjectDraftOutput>(`/api/public/project-create`, input).then((data) => _knownEnums(data, {"props":{"team":{"props":{"upstream":{"anyOf":{"object":{"props":{"roles":{"items":{"enum":["General Contractor","Subcontractor","Crew","Supplier"]}}}}}},"downstream":{"anyOf":{"object":{"props":{"roles":{"items":{"enum":["General Contractor","Subcontractor","Crew","Supplier"]}}}}}},"otherRoles":{"items":{"enum":["General Contractor","Subcontractor","Crew","Supplier"]}}}},"scopeBoundaries":{"props":{"building_scope":{"enum":["complete","shell_only","interior_only","addition_vertical","addition_horizontal","specific"]},"exterior_walls":{"enum":["self","by_others_concrete","by_others_cmu","by_others_tilt","by_others_steel","na"]},"interior_partitions":{"enum":["full","partial","none"]},"roof_structure":{"enum":["trusses","rafters","steel_joist","by_others"]},"envelope_layers":{"items":{"enum":["sheathing","wrb","insulation","siding"]}},"ground_floor":{"enum":["framed_self","slab_by_others","podium_by_others","na"]},"upper_floors":{"enum":["framed_self","ijoist_self","steel_by_others","concrete_by_others","na"]}}},"scope":{"anyOf":{"object":{"props":{"groups":{"items":{"props":{"questions":{"items":{"props":{"input":{"enum":["yes_no","number","dropdown","yes_no_percent","yes_no_floors","yes_no_subtype"]}}}}}}}}}}}}}) as ViewProjectDraftOutput);
}

export interface VoidInvoiceInput {
  id: string;
  reason: string;
}
export interface VoidInvoiceOutput {
  id: string;
  number: string;
  status: string;
  projectId: string;
  projectName: string;
  fromCompany: string | null;
  toCompany: string | null;
  sentByMe: boolean;
  receivedByMe: boolean;
  total: number;
  subtotal: number | null;
  retainage: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  submittedAt: string | null;
  approvedAt?: string | null;
  notes: string | null;
  rejectionReason: string | null;
  voidReason: string | null;
  paymentSent: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  paymentReceived: {
    date: string | null;
    method: string | null;
    reference: string | null;
    note: string | null;
  } | null;
  lines: {
    id: string;
    description: string;
    amount: number;
    note: string | null;
    rejectionReason: string | null;
  }[];
  history: {
    id: string;
    label: string;
    at: string | null;
    company: string | null;
    payment: {
      date: string | null;
      method: string | null;
      reference: string | null;
      note: string | null;
    };
    reason: string | null;
  }[];
  documentUrl: string | null;
  actions: {
    canApprove: boolean;
    canReject: boolean;
    canRecordSent: boolean;
    canConfirmReceived: boolean;
    canRemoveSent: boolean;
    canRemoveReceived: boolean;
    canRejectLines?: boolean;
    canSubmit?: boolean;
    canEdit?: boolean;
    canDelete?: boolean;
    canRevise?: boolean;
    canVoid?: boolean;
    canEditSchedule?: boolean;
    canReviseSchedule?: boolean;
  };
  url: string;
}
/** Voids the company's own returned invoice with a reason, keeping it in the history. */
export function voidInvoice(input: VoidInvoiceInput): Promise<VoidInvoiceOutput> {
  const { id, ...rest } = input;
  return api.post<VoidInvoiceOutput>(`/api/public/invoices/${encodeURIComponent(String(id))}/void`, rest);
}

export interface VoidRfiInput {
  id: string;
}
export interface VoidRfiOutput {
  id: string;
  number: string;
  title: string;
  question: string;
  status: string;
  statusLabel: string;
  tone: "green" | "amber" | "red" | "neutral" | "__unknown__";
  urgencyLabel: string | null;
  fromCompany: string | null;
  toCompany: string | null;
  dueDate: string | null;
  yourMove: boolean;
  projectId: string;
  projectName: string;
  urgency: string;
  askedAt: string | null;
  answer: string | null;
  answeredAt: string | null;
  blockedOrders: {
    id: string;
    number: string;
    title: string;
  }[];
  actions: {
    canAnswer: boolean;
    canClose: boolean;
    canVoid: boolean;
  };
  url: string;
}
/** Voids an open RFI; it cannot be reopened. */
export function voidRfi(input: VoidRfiInput): Promise<VoidRfiOutput> {
  const { id, ...rest } = input;
  return api.post<VoidRfiOutput>(`/api/public/rfis/${encodeURIComponent(String(id))}/void`, rest).then((data) => _knownEnums(data, {"props":{"tone":{"enum":["green","amber","red","neutral"]}}}) as VoidRfiOutput);
}

export interface WriteProposalSummaryInput {
  id: string;
  /**
   * @minItems 1
   * @maxItems 60
   */
  orderIds: string[];
  scopeType: "labor_only" | "labor_materials" | "labor_materials_equipment";
}
export interface WriteProposalSummaryOutput {
  summary: string;
}
/** Writes the quote's intro paragraph for the chosen work orders with the website's AI summary writer. */
export function writeProposalSummary(input: WriteProposalSummaryInput): Promise<WriteProposalSummaryOutput> {
  const { id, ...rest } = input;
  return api.post<WriteProposalSummaryOutput>(`/api/public/projects/${encodeURIComponent(String(id))}/proposal-form`, rest);
}
