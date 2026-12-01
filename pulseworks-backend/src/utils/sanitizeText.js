import sanitizeHtml from "sanitize-html";

export function sanitizeText(value) {
  return sanitizeHtml(value, {
    allowedTags: [],
    allowedAttributes: {},
  })
    .split("")
    .filter((character) => {
      const codePoint = character.charCodeAt(0);
      return codePoint >= 32 && codePoint !== 127;
    })
    .join("")
    .trim();
}

export function normalizeTaskTitle(value) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}
