/** Native capture of an isolated synthetic moving tab, local RTP and an explicit
 * 800 kb/s sender ceiling to expose the detail-vs-fluidity tradeoff. No user media.
 * This is a controlled comparison, not a simulation of every network/device.
 */
import { createServer } from "node:http";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import ts from "typescript";
const title = "entre-native-motion-fixture";
const server = createServer((_req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(`<!doctype html><title>${title}</title><style>html,body{margin:0;background:#101418}canvas{width:1800px;height:1000px;display:block}</style><canvas width="3600" height="2000"></canvas><script>
const c=document.querySelector('canvas'),ctx=c.getContext('2d');let frame=0;
function draw(){frame++;ctx.fillStyle='#101418';ctx.fillRect(0,0,c.width,c.height);for(let row=0;row<24;row++){ctx.fillStyle='hsl('+((frame*3+row*17)%360)+' 55% 40%)';ctx.fillRect((frame*19+row*150)%3700-200,row*80,600,64);ctx.fillStyle='#eef0f2';ctx.font='30px Arial';ctx.fillText('Moving synthetic content '+frame+' · '+row,50,row*80+45);}requestAnimationFrame(draw);}draw();</script>`);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [
    `--auto-select-tab-capture-source-by-title=${title}`,
    "--enable-usermedia-screen-capturing",
    "--autoplay-policy=no-user-gesture-required",
  ],
});
const errors = [];
try {
  const context = await browser.newContext({
    viewport: { width: 1800, height: 1000 },
    deviceScaleFactor: 2,
  });
  const url = "http://127.0.0.1:" + server.address().port;
  const source = await context.newPage();
  await source.goto(url);
  const host = await context.newPage();
  host.on("pageerror", (e) => errors.push(e.message));
  await host.goto(url + "/sender");
  const cdp = await context.newCDPSession(host);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditionsByRule", {
    offline: false,
    matchedNetworkConditions: [
      {
        urlPattern: "",
        latency: 30,
        downloadThroughput: 100000,
        uploadThroughput: 100000,
        packetQueueLength: 40,
        packetLoss: 0,
      },
    ],
  });
  const compiled = ts.transpileModule(
    await fs.readFile("src/lib/media-quality.ts", "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  await host.evaluate(
    async (module) => {
      window.quality = await import(module);
    },
    "data:text/javascript;base64," + Buffer.from(compiled).toString("base64"),
  );
  // Call the genuine picker in a click and restrict selection to this private fixture title.
  await host.evaluate(() => {
    document.title = "entre-motion-sender";
    document.body.innerHTML = "<button>Start fixture capture</button>";
    document.querySelector("button").onclick = async () => {
      try {
        window.capture = await navigator.mediaDevices.getDisplayMedia({
          video: { resizeMode: "none", frameRate: { ideal: 30, max: 30 } },
          audio: false,
          systemAudio: "exclude",
        });
        window.track = window.capture.getVideoTracks()[0];
        await window.track.applyConstraints({
          resizeMode: { exact: "none" },
          frameRate: { ideal: 30, max: 30 },
        });
        window.track.contentHint = "text";
        window.sourceSettings = window.track.getSettings();
        const a = (window.out = new RTCPeerConnection()),
          b = (window.incoming = new RTCPeerConnection());
        a.onicecandidate = (e) => {
          if (e.candidate) b.addIceCandidate(e.candidate);
        };
        b.onicecandidate = (e) => {
          if (e.candidate) a.addIceCandidate(e.candidate);
        };
        b.ontrack = (e) => {
          const video = document.createElement("video");
          video.autoplay = true;
          video.muted = true;
          video.playsInline = true;
          video.srcObject = e.streams[0];
          document.body.append(video);
          video.play().catch(() => {});
        };
        const sender = (window.sender = a.addTrack(
          window.track,
          window.capture,
        ));
        // Keep the same ceiling even while the application changes resolution/FPS.
        const nativeSet = sender.setParameters.bind(sender);
        sender.setParameters = async (params) => {
          for (const encoding of params.encodings) encoding.maxBitrate = 800000;
          return nativeSet(params);
        };
        const vp8 = RTCRtpSender.getCapabilities("video").codecs.filter(
          (c) => c.mimeType === "video/VP8",
        );
        if (vp8.length) a.getTransceivers()[0].setCodecPreferences(vp8);
        await a.setLocalDescription();
        await b.setRemoteDescription(a.localDescription);
        await b.setLocalDescription();
        await a.setRemoteDescription(b.localDescription);
        const params = sender.getParameters();
        params.encodings[0].maxBitrate = 800000;
        params.encodings[0].maxFramerate = 30;
        params.degradationPreference = "maintain-resolution";
        await sender.setParameters(params);
        window.fixtureReady = true;
      } catch (error) {
        window.fixtureError = error.message;
      }
    };
  });
  await host
    .getByRole("button", { name: "Start fixture capture", exact: true })
    .click();
  await host.waitForFunction(
    () => window.fixtureReady || window.fixtureError,
    null,
    { timeout: 20000 },
  );
  assert.equal(await host.evaluate(() => window.fixtureError), undefined);
  await host.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
    null,
    { timeout: 20000 },
  );
  async function sample(name) {
    return host.evaluate(async (name) => {
      async function stats() {
        const values = {
          encoded: 0,
          decoded: 0,
          encodeTime: 0,
          bytes: 0,
          receivedBytes: 0,
          freezes: 0,
        };
        (await window.out.getStats()).forEach((s) => {
          if (s.type === "outbound-rtp" && s.kind === "video")
            Object.assign(values, {
              encoded: s.framesEncoded || 0,
              encodeTime: s.totalEncodeTime || 0,
              bytes: s.bytesSent || 0,
              width: s.frameWidth,
              height: s.frameHeight,
              limitation: s.qualityLimitationReason,
              targetBitrate: s.targetBitrate,
            });
        });
        (await window.incoming.getStats()).forEach((s) => {
          if (s.type === "inbound-rtp" && s.kind === "video")
            Object.assign(values, {
              decoded: s.framesDecoded || 0,
              receivedBytes: s.bytesReceived || 0,
              freezes: s.freezeCount || 0,
            });
        });
        return values;
      }
      const begin = performance.now(),
        a = await stats();
      await new Promise((resolve) => setTimeout(resolve, 8000));
      const b = await stats(),
        seconds = (performance.now() - begin) / 1000;
      return {
        name,
        encodedFPS: (b.encoded - a.encoded) / seconds,
        decodedFPS: (b.decoded - a.decoded) / seconds,
        encodeMsPerFrame:
          ((b.encodeTime - a.encodeTime) * 1000) /
          Math.max(1, b.encoded - a.encoded),
        sentKbps: ((b.bytes - a.bytes) * 8) / seconds / 1000,
        receivedKbps:
          ((b.receivedBytes - a.receivedBytes) * 8) / seconds / 1000,
        newFreezes: b.freezes - a.freezes,
        width: b.width,
        height: b.height,
        limitation: b.limitation,
        targetBitrate: b.targetBitrate,
        configuredCeiling:
          window.sender.getParameters().encodings[0].maxBitrate,
      };
    }, name);
  }
  await host.waitForTimeout(4000);
  const before = await sample("previous text / maintain-resolution / 30");
  const config = await host.evaluate(async () => {
    const q = window.quality;
    await q.applyScreenConstraints(window.track);
    await q.configureScreenSender(window.sender, "original", "60");
    const explicit = {
      constraints: window.track.getConstraints(),
      encoding: window.sender.getParameters().encodings[0],
    };
    await q.applyScreenConstraints(window.track);
    q.setScreenContentHint(window.track);
    await q.configureScreenSender(window.sender, "original", "auto");
    const params = window.sender.getParameters();
    params.encodings[0].maxBitrate = 800000;
    await window.sender.setParameters(params);
    return {
      sourceSettings: window.sourceSettings,
      explicit,
      automatic: {
        constraints: window.track.getConstraints(),
        encoding: window.sender.getParameters().encodings[0],
        preference: window.sender.getParameters().degradationPreference,
        hint: window.track.contentHint,
        capture: window.track.getSettings(),
      },
    };
  });
  assert.equal(config.explicit.constraints.frameRate, undefined);
  assert.equal(config.explicit.encoding.maxFramerate, 60);
  assert.equal(config.automatic.constraints.frameRate, undefined);
  assert.equal(config.automatic.encoding.maxFramerate, undefined);
  assert.equal(config.automatic.preference, "maintain-framerate");
  assert.equal(config.automatic.hint, "motion");
  assert.equal(config.automatic.capture.resizeMode, "none");
  assert.ok(
    config.sourceSettings.width >= 3400,
    JSON.stringify({ sourceSettings: config.sourceSettings }),
  );
  await host.waitForTimeout(6000);
  const after = await sample("motion-first / automatic");
  assert.deepEqual(errors, []);
  const report = {
    ceilingKbps: 800,
    p2pEmulation: true,
    source: {
      width: config.sourceSettings.width,
      height: config.sourceSettings.height,
    },
    adaptedCapture: {
      width: config.automatic.capture.width,
      height: config.automatic.capture.height,
    },
    before,
    after,
  };
  await fs.mkdir("work", { recursive: true });
  await fs.writeFile(
    "work/motion-quality-report.json",
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report));
  assert.ok(
    after.decodedFPS > before.decodedFPS * 1.5,
    "motion adaptation must improve decoded FPS under the same ceiling",
  );
  assert.ok(
    before.receivedKbps < 1120 && after.receivedKbps < 1120,
    "received payload rates must respect the controlled 800 kb/s P2P link",
  );
  console.log(
    "PASS native source resolution requested, explicit FPS applied then cleared from capture/sender, motion-first adaptation and live decoded video under a controlled bitrate ceiling",
  );
  await host.evaluate(() => {
    window.capture.getTracks().forEach((t) => t.stop());
    window.out.close();
    window.incoming.close();
  });
  await context.close();
} finally {
  await browser.close();
  server.close();
}
