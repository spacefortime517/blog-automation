// One-time correction of article PU0036: packing and heavy lifting cost extra.
// Changes an article only if its live text is exactly the text that was corrected.
import { readFileSync } from "node:fs";
import jwt from "jsonwebtoken";

const { BACKEND_URL, ACCESS_TOKEN_SECRET, ADMIN_USER_ID, DRY_RUN } = process.env;
const token = jwt.sign({ userId: ADMIN_USER_ID }, ACCESS_TOKEN_SECRET, { expiresIn: "15m" });
const call = async (method, path, body) => {
  const res = await fetch(`${BACKEND_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path}: HTTP ${res.status}`);
  return (await res.json()).data;
};

const fixes = Object.entries(JSON.parse(readFileSync(new URL("./fixes.json", import.meta.url))));
const todo = [];
for (const [lang, fix] of fixes) {
  const live = await call("GET", `/admin/blog/articles/${fix._id}`);
  if (live?.content === fix.content) console.log(lang, "already corrected");
  else if (live?.content === fix.old && live.slug === fix.slug) todo.push([lang, fix]);
  else throw new Error(`${lang}: live text differs from the expected text, nothing was changed`);
}
console.log(`${todo.length} of ${fixes.length} articles to correct`);
if (DRY_RUN !== "false") process.exit(0);

for (const [lang, fix] of todo) {
  await call("PUT", `/admin/blog/update-article/${fix._id}`, { content: fix.content });
  const after = await call("GET", `/admin/blog/articles/${fix._id}`);
  if (after.content !== fix.content || after.slug !== fix.slug) throw new Error(`${lang}: check after saving failed`);
  console.log(lang, "corrected");
}
