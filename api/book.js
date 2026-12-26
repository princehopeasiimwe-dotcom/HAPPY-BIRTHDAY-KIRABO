// Fetches a Project Gutenberg plain-text book on the server, because the
// browser is not allowed to read it directly (CORS). Uses Project Gutenberg's official mirror, because
// the main website does not allow automated requests.
// Only a numeric book ID is accepted, so this cannot be used as an open proxy.
export default async function handler(req, res) {
  const send = (status, body) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end(body);
  };
  const id = new URL(req.url, "http://localhost").searchParams.get("id") || "";
  if (!/^\d{1,7}$/.test(id)) return send(400, "Invalid book id");

  try {
    const upstream = await fetch(`https://gutenberg.pglaf.org/cache/epub/${id}/pg${id}.txt`);
    if (!upstream.ok) return send(upstream.status === 404 ? 404 : 502, "Book text unavailable");
    const text = await upstream.text();
    res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
    send(200, text);
  } catch {
    send(502, "Book text unavailable");
  }
}