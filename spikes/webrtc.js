// Block A2 spike. Throwaway: not imported by src/ or server/app/.
const role = new URLSearchParams(location.search).get("role") || "phone";
const $ = (id) => document.getElementById(id);
const logEl = $("log");
const log = (text) => {
  logEl.textContent = `${new Date().toISOString().slice(11, 23)} ${text}\n` + logEl.textContent;
};
const setStatus = (text) => {
  $("status").textContent = text;
  log(text);
};

$("title").textContent = `Mappa WebRTC spike: ${role}`;
$("secure").textContent = String(window.isSecureContext);
$("origin").textContent = location.origin;
log(`UA: ${navigator.userAgent}`);

const protocol = location.protocol === "https:" ? "wss" : "ws";
const socket = new WebSocket(`${protocol}://${location.host}/spike-ws/?role=${role}`);
const pc = new RTCPeerConnection({ iceServers: [] });
const pendingCandidates = [];
const send = (message) => socket.send(JSON.stringify(message));

socket.onopen = () => log("signalling socket open");
socket.onerror = () => setStatus("signalling socket ERROR");
socket.onclose = () => log("signalling socket closed");

pc.onicecandidate = (event) => {
  if (!event.candidate) return;
  log(`local candidate: ${event.candidate.candidate.split(" ").slice(4, 8).join(" ")}`);
  send({ type: "candidate", candidate: event.candidate });
};
pc.oniceconnectionstatechange = () => setStatus(`ICE ${pc.iceConnectionState}`);
pc.onconnectionstatechange = () => log(`connection ${pc.connectionState}`);

async function applyRemote(message) {
  if (message.type === "candidate") {
    if (pc.remoteDescription) await pc.addIceCandidate(message.candidate);
    else pendingCandidates.push(message.candidate);
    return;
  }
  await pc.setRemoteDescription(message);
  for (const candidate of pendingCandidates.splice(0)) await pc.addIceCandidate(candidate);
  if (message.type === "offer") {
    await pc.setLocalDescription(await pc.createAnswer());
    send(pc.localDescription.toJSON());
    log("answer sent");
  }
}
socket.onmessage = (event) =>
  applyRemote(JSON.parse(event.data)).catch((error) => log(`signal error: ${error}`));

function watchFrames() {
  const video = $("video");
  let frames = 0;
  const tick = () => {
    frames += 1;
    video.requestVideoFrameCallback(tick);
  };
  video.requestVideoFrameCallback(tick);
  setInterval(async () => {
    const stats = await pc.getStats();
    let line = `frame callbacks=${frames}`;
    stats.forEach((report) => {
      if (report.type === "inbound-rtp" && report.kind === "video") {
        line += ` decoded=${report.framesDecoded} ${report.frameWidth}x${report.frameHeight} fps=${report.framesPerSecond ?? "?"}`;
      }
      if (report.type === "candidate-pair" && report.state === "succeeded" && report.nominated) {
        line += ` rtt=${Math.round((report.currentRoundTripTime ?? 0) * 1000)}ms`;
      }
    });
    $("clock").textContent = line;
  }, 2000);
}

function runLaptop() {
  $("start").style.display = "none";
  pc.addTransceiver("video", { direction: "recvonly" });
  pc.ontrack = (event) => {
    $("video").srcObject = event.streams[0] || new MediaStream([event.track]);
    log(`track received: ${event.track.kind}`);
    watchFrames();
  };
}

function runPhone() {
  $("video").style.display = "none";
  // Millisecond clock on the phone screen: film phone + laptop together to read latency.
  setInterval(() => {
    $("clock").textContent = new Date().toISOString().slice(17, 23);
  }, 33);
  $("start").onclick = async () => {
    $("start").disabled = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      });
      const track = stream.getVideoTracks()[0];
      const settings = track.getSettings();
      log(`camera opened: ${track.label} ${settings.width}x${settings.height} facing=${settings.facingMode}`);
      $("video").style.display = "block";
      $("video").srcObject = stream;
      pc.addTransceiver(track, { direction: "sendonly", streams: [stream] });
      await pc.setLocalDescription(await pc.createOffer());
      const sendOffer = () => send(pc.localDescription.toJSON());
      if (socket.readyState === WebSocket.OPEN) sendOffer();
      else socket.addEventListener("open", sendOffer, { once: true });
      log("offer sent");
    } catch (error) {
      setStatus(`CAMERA/OFFER FAILED: ${error.name}: ${error.message}`);
    }
  };
}

if (role === "laptop") runLaptop();
else runPhone();
