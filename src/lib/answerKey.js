import { highlightJava } from "@/components/exam/JavaHighlighter";

// An FRQ question/part's answer key can have code (answer_key_code, typed in
// the same colored Java editor students answer in), formatted notes
// (answer_key_html, the original rich-text box) and an image. Every place that
// shows a key renders answer_key_html, so this folds the code in front of it
// as colored HTML - one helper instead of teaching each viewer a new field.

// Inline styles on purpose: Tailwind's `prose` gives <pre> a dark background,
// which the Eclipse-style colors (made for white, like the student editor)
// would be unreadable on.
const PRE_STYLE = [
  "background:#ffffff",
  "color:#1e293b",
  "border:1px solid #e2e8f0",
  "border-radius:6px",
  "padding:12px",
  "margin:0 0 8px 0",
  "white-space:pre-wrap",
  "word-break:break-word",
  "tab-size:4",
  "font-family:'JetBrains Mono', Consolas, monospace",
  "font-size:0.8125rem",
  "line-height:1.6",
].join(";");

export function answerKeyHtml(item) {
  if (!item) return "";
  const code = item.answer_key_code || "";
  const notes = item.answer_key_html || "";
  if (!code.trim()) return notes;
  return `<pre class="answer-key-code" style="${PRE_STYLE}">${highlightJava(code)}</pre>${notes}`;
}

export function hasAnswerKey(item) {
  return !!(item && ((item.answer_key_code || "").trim() || item.answer_key_html || item.answer_key_image_url));
}

// Turns a key typed into the formatted-text box (one <p> per line, tabs or
// &nbsp; for indents) back into plain code for the code editor.
export function htmlToCode(html) {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.querySelector("div");
  const lines = [];
  const blocks = root.querySelectorAll("p, li, pre, h1, h2, h3, .ql-code-block");
  if (blocks.length === 0) {
    lines.push(...root.textContent.split("\n"));
  } else {
    blocks.forEach((b) => {
      if (b.tagName === "PRE") lines.push(...b.textContent.replace(/\n$/, "").split("\n"));
      else lines.push(b.textContent);
    });
  }
  return lines
    .map((l) => l.replace(/\u00a0/g, " ").replace(/\t/g, "    ").replace(/\s+$/, ""))
    .join("\n")
    .replace(/^\n+|\n+$/g, "");
}
