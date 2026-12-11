// A real RTCPeerConnection + RTCDataChannel between two tabs of this
// same page. BroadcastChannel (signaling.js) only carries the SDP/ICE
// handshake; the actual CRDT sync payload travels over the data
// channel. No STUN server is configured -- both peers are on
// 127.0.0.1/localhost, so ICE host candidates alone are enough to
// connect without any external infrastructure.
//
// Two tabs can both try to initiate at once ("glare"); this is avoided
// deterministically by having both sides announce their node_id first,
// then letting whichever id sorts lexicographically smaller send the
// offer -- no user-visible race, no "whoever clicked first" ambiguity.
class MeshPeer {
  constructor(nodeId, roomId, { onData, onStateChange }) {
    this.nodeId = nodeId;
    this.onData = onData;
    this.onStateChange = onStateChange;
    this.signaling = new Signaling(roomId);
    this.pc = null;
    this.channel = null;
    this.peerNodeId = null;

    this.signaling.onMessage((msg) => this._handleSignal(msg));
    this.signaling.send({ type: 'hello', from: this.nodeId });
    this._helloInterval = setInterval(() => {
      if (!this.peerNodeId) this.signaling.send({ type: 'hello', from: this.nodeId });
    }, 1000);
  }

  _ensurePeerConnection() {
    if (this.pc) return;
    this.pc = new RTCPeerConnection({ iceServers: [] });
    this.pc.onicecandidate = (event) => {
      // RTCIceCandidate instances aren't structured-cloneable through
      // BroadcastChannel in every browser; toJSON() gives a plain
      // RTCIceCandidateInit object, which addIceCandidate() also accepts.
      if (event.candidate) this.signaling.send({ type: 'ice', from: this.nodeId, candidate: event.candidate.toJSON() });
    };
    this.pc.onconnectionstatechange = () => this.onStateChange(this.pc.connectionState);
    this.pc.ondatachannel = (event) => this._bindChannel(event.channel);
  }

  async _handleSignal(msg) {
    if (msg.from === this.nodeId) return;

    if (msg.type === 'hello') {
      if (this.peerNodeId) return;
      this.peerNodeId = msg.from;
      clearInterval(this._helloInterval);
      this._ensurePeerConnection();
      if (this.nodeId < this.peerNodeId) await this._makeOffer();
      this.signaling.send({ type: 'hello', from: this.nodeId });
      return;
    }
    if (msg.type === 'offer') {
      this._ensurePeerConnection();
      await this.pc.setRemoteDescription(msg.sdp);
      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      this.signaling.send({ type: 'answer', from: this.nodeId, sdp: answer });
    } else if (msg.type === 'answer') {
      await this.pc.setRemoteDescription(msg.sdp);
    } else if (msg.type === 'ice') {
      try {
        await this.pc.addIceCandidate(msg.candidate);
      } catch (e) {
        /* benign race between ICE candidates and setRemoteDescription */
      }
    }
  }

  async _makeOffer() {
    this.channel = this.pc.createDataChannel('udhavi-sync');
    this._bindChannel(this.channel);
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    this.signaling.send({ type: 'offer', from: this.nodeId, sdp: offer });
  }

  _bindChannel(channel) {
    this.channel = channel;
    channel.onmessage = (event) => this.onData(JSON.parse(event.data));
    channel.onopen = () => this.onStateChange('datachannel-open');
    channel.onclose = () => this.onStateChange('datachannel-closed');
  }

  send(payload) {
    if (this.channel && this.channel.readyState === 'open') {
      this.channel.send(JSON.stringify(payload));
    }
  }

  close() {
    clearInterval(this._helloInterval);
    this.signaling.close();
    if (this.pc) this.pc.close();
  }
}
