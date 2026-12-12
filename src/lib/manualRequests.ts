import { API_URL, ApiError } from "./api";

export const manualRequestLimits = { productName: 160, manufacturerName: 120, modelName: 120 };

export function getManualRequestPrefill(value?: string | string[]) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, manualRequestLimits.productName)
    .replace(/[\ud800-\udfff]$/u, "");
}

export async function submitManualRequest({ productName, manufacturerName, modelName }: {
  productName: string;
  manufacturerName: string;
  modelName: string;
}) {
  const response = await fetch(`${API_URL}/api/manual-requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      productName: productName.trim(),
      manufacturerName: manufacturerName.trim() || undefined,
      modelName: modelName.trim() || undefined
    })
  });
  if (!response.ok) throw ApiError.fromResponse(response, "설명서 요청을 보내지 못했습니다.");
}
