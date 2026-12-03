export class FormBodyError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
  }
}

export async function readBoundedFormData(request: Request, maxBytes: number): Promise<FormData> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) {
    throw new FormBodyError("Upload is too large.", 413);
  }
  const contentType = request.headers.get("content-type");
  if (!contentType?.toLowerCase().startsWith("multipart/form-data;") || !request.body) {
    throw new FormBodyError("Invalid upload.", 400);
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new FormBodyError("Upload is too large.", 413);
      }
      chunks.push(value);
    }
    const body = Buffer.concat(chunks, size);
    return await new Request(request.url, {
      method: "POST",
      headers: { "content-type": contentType },
      body,
    }).formData();
  } catch (error) {
    if (error instanceof FormBodyError) throw error;
    throw new FormBodyError("Invalid upload.", 400);
  } finally {
    reader.releaseLock();
  }
}
