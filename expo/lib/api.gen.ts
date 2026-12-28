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
  url: string;
}
/** Approves an order waiting on the signed-in person's company, through the website's own approval rules. */
export function approveOrder(input: ApproveOrderInput): Promise<ApproveOrderOutput> {
  const { id, ...rest } = input;
  return api.post<ApproveOrderOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/approve`, rest);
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
  url: string;
}
/** One change order or work order the signed-in person may see, with what they may do with it. */
export function getOrder(input: GetOrderInput): Promise<GetOrderOutput> {
  const { id, ...rest } = input;
  return api.get<GetOrderOutput>(`/api/public/orders/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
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
  return api.get<GetProjectOutput>(`/api/public/projects/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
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
  }[];
}
/** The projects the signed-in person's companies own or have joined, running jobs first. */
export function listProjects(): Promise<ListProjectsOutput> {
  return api.get<ListProjectsOutput>(`/api/public/projects`);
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
  url: string;
}
/** Accepts or rejects every crew entry waiting on the signed-in person's company, in one review, through the website's own rules. */
export function reviewCrewHours(input: ReviewCrewHoursInput): Promise<ReviewCrewHoursOutput> {
  const { id, ...rest } = input;
  return api.post<ReviewCrewHoursOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/crew-hours`, rest);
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
  url: string;
}
/** Rejects an order waiting on the signed-in person's company, or returns a crew's order for correction, with a reason. */
export function sendBackOrder(input: SendBackOrderInput): Promise<SendBackOrderOutput> {
  const { id, ...rest } = input;
  return api.post<SendBackOrderOutput>(`/api/public/orders/${encodeURIComponent(String(id))}/send-back`, rest);
}
