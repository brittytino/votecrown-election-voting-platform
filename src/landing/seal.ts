const BOX = [["K7QM-2XPD-9HTB-VW4R", "a"], ["R3WN-8KFY-CM6J-T2ZQ", "b"], ["9DXH-PV5T-4QKA-MB7E", "c"], ["TB4Y-JN9C-W2RF-6HKX", "b"], ["5MZE-QA8G-XD3P-KY9W", "a"], ["HF2V-6TBR-N8WE-3CJM", "c"], ["XP9K-E4MD-7GYH-QT5A", "b"]];
const sha = async (t: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))), (b) => b.toString(16).padStart(2, "0")).join("");

/** The same steps as the server: hash each ballot, sort, then hash in pairs until one is left. The visitor's ballot is in the box. */
export async function seal(receipt: string, pick: string | null, forged: boolean) {
  // Browsers only offer SHA-256 on https and localhost.
  if (!crypto.subtle) return "";
  const mine = [receipt || "C6RA-W3ZJ-KF2X-8NVD", pick ?? "a"];
  if (forged) mine[1] = mine[1] === "a" ? "b" : "a";
  let level = (await Promise.all([...BOX, mine].map(([r, p]) => sha(`${r}|${JSON.stringify({ leader: { picks: [p] } })}`)))).sort();
  while (level.length > 1) level = await Promise.all(Array.from({ length: Math.ceil(level.length / 2) }, (_, i) => (level[i * 2 + 1] ? sha(level[i * 2] + level[i * 2 + 1]) : level[i * 2])));
  return level[0];
}
