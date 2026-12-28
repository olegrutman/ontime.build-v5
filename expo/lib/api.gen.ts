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

export interface GetTodayOutput {
  items: {
    id: string;
    kind: "invoice" | "order" | "field_report" | "invite" | "__unknown__";
    title: string;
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
