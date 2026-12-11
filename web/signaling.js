// Same-origin browser tabs can't reach a real signaling SERVER for a
// local single-machine demo, so BroadcastChannel (a real browser API
// for cross-tab messaging within one origin) carries the WebRTC SDP
// offer/answer and ICE candidates instead. The actual data sync that
// follows travels over a real RTCDataChannel, not over this channel --
// this is signaling only, exactly like a real signaling server would be.
class Signaling {
  constructor(roomId) {
    this.channel = new BroadcastChannel(`udhavi-signal-${roomId}`);
  }

  send(message) {
    this.channel.postMessage(message);
  }

  onMessage(handler) {
    this.channel.addEventListener('message', (event) => handler(event.data));
  }

  close() {
    this.channel.close();
  }
}
