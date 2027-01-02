import {spawn} from "node:child_process";
import {mkdtemp, readFile, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {once} from "node:events";

export async function openBrowser(url) {
    const profile = await mkdtemp(join(tmpdir(),"gymtracker-e2e-"));
    const executable = process.env.CHROME_BIN || (process.platform === "win32"
        ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" : "google-chrome");
    const args = ["--headless",...(process.env.CI && process.platform !== "win32" ? ["--no-sandbox","--disable-dev-shm-usage"] : []),"--remote-debugging-port=0","--no-first-run",
        "--disable-back-forward-cache","--no-proxy-server","--disable-component-update","--disable-background-networking","--disable-extensions","--disable-gpu","--user-data-dir="+profile,"about:blank"];
    const child = spawn(executable,args,{windowsHide:true,stdio:["ignore","ignore","pipe"]});
    const exited = once(child,"exit").catch(() => {});
    let launchError;
    let stderr = "";
    let announcedPort;
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", chunk => {
        stderr = (stderr + chunk).slice(-16000);
        const match = stderr.match(/DevTools listening on ws:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):(\d+)\/devtools\/browser\//);
        if (match) announcedPort = Number(match[1]);
    });
    child.on("error", error => { launchError = error; });
    let socket;
    async function close() {
        if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({id:0,method:"Browser.close"}));
        socket?.close();
        child.kill();
        await Promise.race([exited,delay(1000)]);
        await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:150}).catch(() => {});
    }
    try {
        let port;
        const deadline = Date.now() + 30000;
        while (Date.now() < deadline) {
            if (launchError) throw launchError;
            if (child.exitCode !== null || child.signalCode !== null) {
                throw Error("Chromium exited during startup: "+(child.exitCode ?? child.signalCode)+"\n"+stderr);
            }
            // Some Chromium builds announce the port on stderr before (or instead of) writing the profile file.
            let candidate = announcedPort;
            if (!candidate) {
                try { candidate = Number((await readFile(join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0]); }
                catch { /* The browser is still starting. */ }
            }
            if (candidate > 0 && candidate <= 65535) {
                try {
                    const response = await fetch("http://127.0.0.1:"+candidate+"/json/version",{signal:AbortSignal.timeout(1000)});
                    if (response.ok && (await response.json()).webSocketDebuggerUrl) {
                        port = candidate;
                        break;
                    }
                } catch { /* Wait for the debug HTTP endpoint to become ready. */ }
            }
            await delay(100);
        }
        if (!port) throw Error("Chromium debug endpoint did not start: "+executable+"\n"+stderr);
        const target = await fetch("http://127.0.0.1:"+port+"/json/new?"+encodeURIComponent(url),{method:"PUT",signal:AbortSignal.timeout(30000)});
        if (!target.ok) throw Error("Chromium could not create the test tab");
        socket = new WebSocket((await target.json()).webSocketDebuggerUrl);
        await once(socket,"open");
        const pending = new Map();
        let id=0;
        socket.onmessage = ({data}) => {
            const msg=JSON.parse(data);
            const request=pending.get(msg.id);
            if (!request) return;
            pending.delete(msg.id);
            clearTimeout(request.timer);
            if (msg.error) request.reject(Error(msg.error.message)); else request.resolve(msg.result);
        };
        const send = (method,params={}) => new Promise((resolve,reject) => {
            const seq=++id;
            const timer=setTimeout(() => { pending.delete(seq); reject(Error("Chromium timed out: "+method)); },method === "Page.navigate" ? 30000 : 10000);
            pending.set(seq,{resolve,reject,timer});
            socket.send(JSON.stringify({id:seq,method,params}));
        });
        async function evaluate(expression) {
            const result=await send("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});
            if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
            return result.result.value;
        }
        async function wait(expression) {
            for(let i=0;i<100;i++) {
                try {
                    if(await evaluate("Boolean("+expression+")")) return;
                } catch (error) {
                    // A reload can discard the execution context while polling the next document.
                    if (!/Inspected target navigated or closed|Execution context was destroyed|Cannot find context/.test(error.message)) throw error;
                }
                await delay(100);
            }
            throw Error("Timed out waiting for "+expression+"\n"+await evaluate("document.body?.innerText.slice(0,600) ?? ''"));
        }
        // Target the actual test page after attaching. Windows can open a second startup tab.
        await send("Page.enable");
        await wait("location.origin === "+JSON.stringify(new URL(url).origin));
        return {send,evaluate,wait,close};
    } catch (error) {await close(); throw error;}
}
