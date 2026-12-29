/**
 * M684 - Verify that the final rendered customer pages contain their content.
 *
 * Usage:
 *   npx tsx scripts/check-m684-workbench-live-render.ts [base URL]
 *
 * Without a base URL, starts the local production build and stops it afterwards.
 * With a base URL, checks that running server or deployment without bypassing protection.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import path from "node:path";

const PAGES = [
  "/",
  "/launch",
  "/workspace",
  "/workbench",
  "/workbench/proof",
  "/workbench/pilot",
  "/workbench/acceptance",
  "/workbench/convert",
] as const;

function flightPayload(html: string): string {
  const chunks: string[] = [];
  const scripts = html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi);
  for (const script of scripts) {
    const body = script[1].trim();
    const prefix = "self.__next_f.push(";
    if (!body.startsWith(prefix)) continue;
    const end = body.lastIndexOf(")");
    try {
      const value: unknown = JSON.parse(body.slice(prefix.length, end));
      if (Array.isArray(value) && typeof value[1] === "string") chunks.push(value[1]);
    } catch {
      // The original HTML is also scanned for encoded error rows.
    }
  }
  return chunks.join("");
}

/** Apply React's completed streaming replacements, as the browser does. */
function resolveStreamedContent(html: string): string {
  let result = html;
  const replacements = Array.from(html.matchAll(/\$RC\("(B:[^"]+)","(S:[^"]+)"\)/g));
  for (const replacement of replacements) {
    const boundaryId = replacement[1];
    const segmentId = replacement[2];
    const marker = '<template id="' + boundaryId + '"></template>';
    const segmentStart = result.indexOf('<div hidden id="' + segmentId + '">');
    let boundary = result.indexOf(marker);
    if (segmentStart < 0 || boundary < 0) continue;

    const openEnd = result.indexOf(">", segmentStart) + 1;
    const divs = /<\/?div\b[^>]*>/gi;
    divs.lastIndex = openEnd;
    let depth = 1;
    let closeStart = -1;
    let closeEnd = -1;
    let m: RegExpExecArray | null;
    while ((m = divs.exec(result)) !== null) {
      depth += m[0].startsWith("</") ? -1 : 1;
      if (depth === 0) {
        closeStart = m.index;
        closeEnd = divs.lastIndex;
        break;
      }
    }
    if (closeStart < 0) continue;
    const content = result.slice(openEnd, closeStart);
    result = result.slice(0, segmentStart) + result.slice(closeEnd);
    boundary = result.indexOf(marker);

    const comments = /<!--[\s\S]*?-->/g;
    comments.lastIndex = boundary + marker.length;
    let nesting = 0;
    let end = -1;
    while ((m = comments.exec(result)) !== null) {
      const c = m[0];
      if (["<!--$-->", "<!--$?-->", "<!--$~-->", "<!--$!-->", "<!--&-->"].includes(c)) nesting++;
      else if (c === "<!--/$-->" || c === "<!--/&-->") {
        if (nesting === 0) {
          end = m.index;
          break;
        }
        nesting--;
      }
    }
    if (end < 0) continue;
    result = result.slice(0, boundary) + content + result.slice(end);
  }
  return result;
}

function inspectPage(route: string, status: number, html: string): string[] {
  const problems: string[] = [];
  if (status !== 200) problems.push("expected HTTP 200, received " + status);

  const markup = resolveStreamedContent(html)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");
  const digests = new Set<string>();

  for (const m of html.matchAll(/\bdata-(?:dgst|next-error-digest)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    digests.add(m[1] ?? m[2] ?? "(empty)");
  }
  const decoded = flightPayload(html);
  const raw = html.split(String.fromCharCode(92) + '"').join('"');
  for (const source of [decoded, raw]) {
    for (const m of source.matchAll(/(?:^|[^0-9a-zA-Z])[0-9a-f]+:E\{([^{}]*)\}/g)) {
      const digest = /"digest"\s*:\s*"([^"]*)"/.exec(m[1]);
      digests.add(digest?.[1] || "(flight error)");
    }
  }
  for (const digest of digests) problems.push("render error digest: " + digest);

  const text = markup
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

  if (/This page could(?:n't|n’t| not) load|Application error: a (?:server|client)-side exception/i.test(text)) {
    problems.push("page displays an application error");
  }
  if (/\bdata-panel-unavailable\s*=/.test(markup)) {
    problems.push("one or more sections are unavailable");
  }

  if (route === "/workbench") {
    const ids = new Set<string>();
    for (const tag of markup.matchAll(/<[a-z][a-z0-9-]*\b[^>]*>/gi)) {
      const id = /\s+id\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag[0]);
      if (id) ids.add(id[1] ?? id[2] ?? "");
    }
    for (const id of ["run-your-workload", "proven-results"]) {
      if (!ids.has(id)) problems.push("missing #" + id + " in rendered HTML");
    }
    if (!text.includes("Bring a workload. We test it. You see the proof.")) {
      problems.push("missing Workbench introduction");
    }
  }
  if (route === "/launch" && !/\bid="proven-results"/.test(markup)) {
    problems.push("missing #proven-results in rendered HTML");
  }

  if (!text) problems.push("no rendered page content");
  if (/\bdata-panel-loading\s*=/.test(markup) || /Loading workbench|Loading results…/i.test(text)) {
    problems.push("loading fallback remains in the final HTML");
  }
  return problems;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("Could not allocate a local port"));
        return;
      }
      server.close(() => resolve(address.port));
    });
  });
}

async function startLocalBuild(): Promise<{ child: ChildProcess; base: string }> {
  const root = process.cwd();
  if (!existsSync(path.join(root, ".next", "BUILD_ID"))) {
    throw new Error("No production build found. Run the production build first or pass a base URL.");
  }
  const port = await freePort();
  const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
  const child = spawn(process.execPath, [nextBin, "start", root, "-H", "127.0.0.1", "-p", String(port)], {
    cwd: root,
    env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "inherit", "inherit"],
  });
  const base = "http://127.0.0.1:" + port;
  try {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) throw new Error("Local production server exited with code " + child.exitCode);
      try {
        await fetch(base, { redirect: "manual", signal: AbortSignal.timeout(30000) });
        return { child, base };
      } catch {
        await sleep(200);
      }
    }
    throw new Error("Local production server did not start");
  } catch (error) {
    child.kill("SIGTERM");
    throw error;
  }
}

async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return;
  const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
  child.kill("SIGTERM");
  await Promise.race([exited, sleep(5000)]);
  if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
}

function selfTest(): boolean {
  const good =
    '<html><body><main><h1>Bring a workload. We test it. You see the proof.</h1>' +
    '<section id="run-your-workload">Run</section><section id="proven-results">Results</section></main></body></html>';
  const flight = (row: string) =>
    "<script>self.__next_f.push(" + JSON.stringify([1, row]) + ")<\/script>";
  const cases: Array<[string, number, string, boolean]> = [
    ["complete page", 200, good, true],
    ["ordinary receipt digest", 200, good + flight('1:{"digest":"receipt-value"}\n'), true],
    ["non-200 response", 500, good, false],
    ["empty HTTP 200", 200, "", false],
    ["HTML error digest", 200, good + '<template data-dgst="1892950458"></template>', false],
    ["flight error digest", 200, good + flight('1c:E{"digest":"1892950458"}\n'), false],
    ["missing runner", 200, good.replace('id="run-your-workload"', ""), false],
    ["missing results", 200, good.replace('id="proven-results"', ""), false],
    ["anchors only in flight data", 200, good.replace('id="proven-results"', "") + flight('{"id":"proven-results"}'), false],
    ["loading fallback", 200, "<html><body><div>Loading workbench…</div></body></html>", false],
    ["unavailable section", 200, good + '<p data-panel-unavailable="panel">Unavailable</p>', false],
  ];
  let ok = true;
  for (const [name, status, html, expected] of cases) {
    const passed = inspectPage("/workbench", status, html).length === 0;
    if (passed !== expected) {
      ok = false;
      console.error("FAIL [self-test] " + name);
    }
  }
  console.log(ok ? "M684 response self-test PASSED." : "M684 response self-test FAILED.");
  return ok;
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--self-test") return selfTest() ? 0 : 1;
  if (args.length > 1 || args[0]?.startsWith("-")) {
    console.error("Usage: npx tsx scripts/check-m684-workbench-live-render.ts [base URL | --self-test]");
    return 1;
  }

  let child: ChildProcess | undefined;
  let workbenchOnly = false;
  try {
    let base: URL;
    if (args[0]) {
      base = new URL(args[0]);
      if (base.protocol !== "http:" && base.protocol !== "https:") throw new Error("Base URL must use HTTP or HTTPS");
      if (base.pathname === "/workbench" || base.pathname === "/workbench/") {
        workbenchOnly = true;
      } else if (base.pathname !== "/" && base.pathname !== "") {
        throw new Error("Pass a base URL or the URL of /workbench");
      }
    } else {
      const local = await startLocalBuild();
      child = local.child;
      base = new URL(local.base);
    }
    const pages: readonly string[] = workbenchOnly ? ["/workbench"] : PAGES;
    let failures = 0;
    for (const route of pages) {
      try {
        const url = new URL(route, base.origin);
        let response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(60000) });
        // Accept only a same-origin canonical trailing-slash redirect.
        if ([301, 302, 307, 308].includes(response.status)) {
          const location = response.headers.get("location");
          const target = location ? new URL(location, url) : null;
          if (
            target &&
            target.origin === url.origin &&
            target.pathname.replace(/\/$/, "") === url.pathname.replace(/\/$/, "") &&
            !target.search
          ) {
            response = await fetch(target, { redirect: "manual", signal: AbortSignal.timeout(60000) });
          } else {
            failures++;
            console.error("FAIL " + route + ": redirected (HTTP " + response.status + "); the page may be protected");
            continue;
          }
        }
        const html = await response.text();
        const problems = inspectPage(route, response.status, html);
        if (problems.length) {
          failures++;
          console.error("FAIL " + route + ": " + problems.join("; "));
        } else {
          console.log("PASS " + route + " (HTTP " + response.status + ")");
        }
      } catch (error) {
        failures++;
        console.error("FAIL " + route + ": " + (error instanceof Error ? error.message : String(error)));
      }
    }
    console.log(
      failures === 0
        ? "M684 live render check PASSED (" + pages.length + " pages)."
        : "M684 live render check FAILED (" + failures + " of " + pages.length + " pages)."
    );
    return failures === 0 ? 0 : 1;
  } catch (error) {
    console.error("M684 live render check FAILED: " + (error instanceof Error ? error.message : String(error)));
    return 1;
  } finally {
    if (child) await stop(child);
  }
}

main().then((code) => {
  process.exitCode = code;
});
