import http from "node:http";
import { spawn } from "node:child_process";

const binary = process.argv[2];
if (!binary) throw new Error("Pass the installed Veloce executable path");

let ready;
const completed = new Promise((resolve) => { ready = resolve; });
const server = http.createServer((request, response) => {
  if (request.url === "/ready") {
    response.writeHead(204).end();
    ready(true);
    return;
  }
  response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
  response.end("<!doctype html><meta name='viewport' content='width=device-width'><title>Veloce Linux smoke test</title><script>window.addEventListener('load',()=>fetch('/ready',{cache:'no-store'}))</script>");
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/`;
const child = spawn("xvfb-run", ["-a", binary, url], { detached: true, stdio: ["ignore", "pipe", "pipe"] });
let output = "";
child.stdout.on("data", (data) => { output += data.toString(); });
child.stderr.on("data", (data) => { output += data.toString(); });
child.once("error", (error) => { output += String(error); ready(false); });
child.once("exit", () => { setTimeout(() => ready(false), 1000); });
const timeout = setTimeout(() => ready(false), 35000);
const loaded = await completed;
clearTimeout(timeout);
try { process.kill(-child.pid, "SIGTERM"); } catch { /* process already exited */ }
server.close();
if (!loaded) {
  process.stderr.write(`Veloce did not render and execute the local page within 35 seconds.\n${output.slice(-4000)}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write("Veloce rendered the local page and executed its JavaScript under WebKitGTK.\n");
}
