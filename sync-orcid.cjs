const { writeFile, rename, unlink } = require("node:fs/promises");
const { resolve } = require("node:path");
const { api, extract } = require("./works.js");

async function sync() {
  const response = await fetch(api, {
    headers: { Accept: "application/json", "User-Agent": "BoyanSuAcademicHomepage/1.0" },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("ORCID HTTP " + response.status);
  const works = extract(await response.json());
  const publicSnapshot = { checkedAt: new Date().toISOString(), works };
  const destination = resolve(__dirname, "orcid-works.js");
  const temporary = destination + ".tmp";
  try {
    await writeFile(temporary, "globalThis.BOYAN_SNAPSHOT = " + JSON.stringify(publicSnapshot, null, 2) + ";\n");
    await rename(temporary, destination);
  } finally {
    await unlink(temporary).catch(() => {});
  }
  console.log("Updated snapshot: " + works.length + " public ORCID works.");
}

sync().catch((failure) => {
  console.error(failure.message);
  process.exitCode = 1;
});
