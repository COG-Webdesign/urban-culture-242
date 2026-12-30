// Some posts use two opening quotation marks around a title.
export function postTitle(caption, id) {
  const title = caption.match(/[«“”"]\s*([^«»“”"\n]{1,120}?)\s*[»“”"]/u)?.[1]?.trim();
  const artist = caption.match(/@[a-z\d_.]+/i)?.[0];
  if (title) return [title, artist].filter(Boolean).join(" · ");
  const line = caption.split("\n").find(text => text.trim() && !text.includes("📍"))?.trim();
  if (!line) return "Instagram · " + id;
  if (line.length <= 120) return line;
  return line.slice(0, 120).replace(/\s+\S*$/, "").replace(/[\s,«“”"]+$/, "") + "…";
}
