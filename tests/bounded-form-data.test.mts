import assert from "node:assert/strict";
import { test } from "node:test";
import { FormBodyError, readBoundedFormData } from "../src/lib/bounded-form-data";

test("parses a bounded multipart upload without Content-Length", async () => {
  const form = new FormData();
  form.set("file", new File(["small image"], "photo.png", { type: "image/png" }));
  const request = new Request("http://localhost/upload", { method: "POST", body: form });
  const parsed = await readBoundedFormData(request, 1024);
  assert.equal((parsed.get("file") as File).name, "photo.png");
});

test("rejects an oversized streamed body without Content-Length", async () => {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(8));
      controller.enqueue(new Uint8Array(8));
      controller.close();
    },
  });
  const request = new Request("http://localhost/upload", {
    method: "POST", headers: { "content-type": "multipart/form-data; boundary=test" },
    body, duplex: "half",
  } as RequestInit & { duplex: "half" });
  await assert.rejects(() => readBoundedFormData(request, 10),
    (error) => error instanceof FormBodyError && error.status === 413);
});

test("rejects a declared oversized body and malformed multipart data", async () => {
  const declared = new Request("http://localhost/upload", {
    method: "POST",
    headers: { "content-type": "multipart/form-data; boundary=test", "content-length": "11" },
    body: "12345678901",
  });
  await assert.rejects(() => readBoundedFormData(declared, 10),
    (error) => error instanceof FormBodyError && error.status === 413);

  const malformed = new Request("http://localhost/upload", {
    method: "POST", headers: { "content-type": "multipart/form-data; boundary=test" }, body: "not multipart",
  });
  await assert.rejects(() => readBoundedFormData(malformed, 1024),
    (error) => error instanceof FormBodyError && error.status === 400);
});
