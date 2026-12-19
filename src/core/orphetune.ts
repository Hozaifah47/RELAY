import { spawn } from "node:child_process";
import { join } from "node:path";
import { layout, revision } from "./team-workspace";
import type { Team } from "../shared/team";

const patches = {
  "parse-ms": `function parse(input){return input.split('\\n').map(line=>{const m=line.match(/^\\[(\\d+):(\\d+)\\.(\\d{3})\\](.*)$/);if(!m)throw Error('Invalid timing');return {ms:+m[1]*60000 + +m[2]*1000 + +m[3],text:m[4]}})}`,
  "forward-only": `let index=-1;function display(lines,t){while(lines[index+1]?.ms<=t)index++;return lines[index]?.text}`,
  "binary-search": `function display(lines,t){let lo=0,hi=lines.length;while(lo<hi){const mid=(lo+hi)>>1;if(lines[mid].ms<=t)lo=mid+1;else hi=mid}return lines[lo-1]?.text}`,
};
const test = `const lines=parse('[00:01.005]One\\n[00:03.000]Two')
if(lines[0].ms!==1005||display(lines,3100)!=='Two')throw Error('Offline timing')
if(display(lines,1020)!=='One'){console.log('FAIL backward seek at 1020 ms');process.exit(1)}
if(display(lines,1)!==undefined)throw Error('Before first cue')
console.log('PASS offline playback and backward seek')`;
function runCode(code: string, cwd: string, signal: AbortSignal) {
  return new Promise<{ exit: number | null; output: string }>(
    (resolve, reject) => {
      const child = spawn(process.execPath, ["-e", code], {
        shell: false,
        cwd,
        env: { ELECTRON_RUN_AS_NODE: "1" },
        signal,
        timeout: 5000,
      });
      let output = "";
      child.stdout.on("data", (bytes) => (output += String(bytes)));
      child.stderr.resume();
      child.on("error", reject);
      child.on("close", (exit) => resolve({ exit, output: output.trim() }));
    },
  );
}
export function source(id: string) {
  const answer =
    id === "Parser"
      ? "parse-ms"
      : id === "Display"
        ? "forward-only"
        : "binary-search";
  return { answer, text: patches[answer] };
}
export async function playback(
  t: Team,
  repaired: boolean,
  signal: AbortSignal,
) {
  const integration = join(t.directory, "integration");
  const parser = source("Parser").text,
    display = source(repaired ? "Repair" : "Display").text;
  revision(join(integration, "parser.cjs"), parser);
  revision(join(integration, repaired ? "fixed.cjs" : "display.cjs"), display);
  const result = await runCode(
    [parser, display, test].join("\n"),
    integration,
    signal,
  );
  revision(join(integration, "layout.html"), layout);
  revision(join(t.directory, "original", "layout.html"), layout);
  if (
    repaired
      ? result.exit !== 0
      : result.exit !== 1 || !result.output.includes("FAIL backward seek")
  )
    throw Error("Unexpected test result");
  return (
    result.output + " · exit " + result.exit + " · layout SHA-256 unchanged"
  );
}
