const RANGE = /^bytes=(\d*)-(\d*)$/;

/**
 * Workers static assets answer a Range request with the whole file, and Safari won't play a video served that way.
 * @param {Request} request
 * @param {Response} response
 */
export async function withRange(request, response) {
  if (response.status !== 200) return response;
  const headers = new Headers(response.headers);
  headers.set("Accept-Ranges", "bytes");
  const [, from, to] = RANGE.exec(request.headers.get("Range") ?? "") ?? [];
  if (request.method !== "GET" || !(from || to)) return new Response(response.body, { status: 200, headers });

  const file = await response.arrayBuffer();
  const size = file.byteLength;
  const start = from ? Number(from) : Math.max(size - Number(to), 0);
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  if (from && to && Number(to) < start) return new Response(file, { status: 200, headers });
  headers.delete("Content-Length");
  if (start > end) {
    headers.set("Content-Range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  return new Response(file.slice(start, end + 1), { status: 206, headers });
}
