import { ApiError, getToken } from './api';

/** Real server-side Gemini check. A provider/configuration failure never accepts a photo. */
export async function checkContainer(image: string): Promise<'Yes' | 'No'> {
  let response: Response;
  try {
    response = await fetch('/api/container-check', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ image }), signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new ApiError('IMAGE_SERVICE_UNAVAILABLE', 'Photo checking could not connect. Please retry.', 0);
  }
  const data = await response.json().catch(() => null) as { ok?: boolean; result?: string; code?: string; error?: string } | null;
  if (!response.ok || !data?.ok) throw new ApiError(data?.code ?? 'IMAGE_SERVICE_UNAVAILABLE', data?.error ?? 'Photo checking is unavailable. Please retry.', response.status);
  if (data.result !== 'Yes' && data.result !== 'No') throw new ApiError('IMAGE_SERVICE_UNAVAILABLE', 'Photo checking returned an invalid response. Please retry.', 502);
  return data.result;
}
