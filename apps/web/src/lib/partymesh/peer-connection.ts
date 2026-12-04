import {
  PARTY_MESH_PROTOCOL_VERSION,
  PartyMeshDataChannelMessage,
  PartyMeshPeerDiagnostics,
  PartyMeshPeerPresence,
} from "./types";

export type SignalHandler = (signal: {
  type: "offer" | "answer" | "candidate" | "disconnect";
  sdp?: string;
  candidate?: RTCIceCandidateInit;
}) => void;

export type MessageHandler = (
  msg: PartyMeshDataChannelMessage,
  peer: PartyMeshPeerConnection
) => void;

export class PartyMeshPeerConnection {
  public readonly spaceId: string;
  public readonly remoteUserId: string;
  public readonly remoteDisplayName: string;

  private peerConnection: RTCPeerConnection | null = null;
  private controlChannel: RTCDataChannel | null = null;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private remoteDescriptionSet = false;

  private presence: PartyMeshPeerPresence = "connecting";
  private candidateType: "host" | "srflx" | "relay" | "unknown" = "unknown";
  private latencyMs: number | undefined = undefined;
  private lastSeenAt: string | undefined = undefined;
  private bytesSent = 0;
  private bytesReceived = 0;

  private sendSignal: SignalHandler;
  private onMessage: MessageHandler;
  private onStateChange: () => void;
  private pingInterval: NodeJS.Timeout | null = null;
  private isClosed = false;

  constructor(
    spaceId: string,
    remoteUserId: string,
    remoteDisplayName: string,
    iceServers: RTCIceServer[],
    sendSignal: SignalHandler,
    onMessage: MessageHandler,
    onStateChange: () => void
  ) {
    this.spaceId = spaceId;
    this.remoteUserId = remoteUserId;
    this.remoteDisplayName = remoteDisplayName;
    this.sendSignal = sendSignal;
    this.onMessage = onMessage;
    this.onStateChange = onStateChange;

    this.initRTCPeer(iceServers);
  }

  private initRTCPeer(iceServers: RTCIceServer[]) {
    if (typeof RTCPeerConnection === "undefined") {
      this.presence = "offline";
      return;
    }

    this.peerConnection = new RTCPeerConnection({ iceServers });

    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate && !this.isClosed) {
        this.sendSignal({
          type: "candidate",
          candidate: event.candidate.toJSON(),
        });
      }
    };

    this.peerConnection.oniceconnectionstatechange = () => {
      this.updateConnectionState();
    };

    this.peerConnection.onconnectionstatechange = () => {
      this.updateConnectionState();
    };

    this.peerConnection.ondatachannel = (event) => {
      if (event.channel.label === "partymesh-control") {
        this.setupControlChannel(event.channel);
      }
    };
  }

  public async initiateOffer(): Promise<void> {
    if (!this.peerConnection || this.isClosed) return;
    this.presence = "connecting";
    this.onStateChange();

    // Create control data channel on the offering peer
    const dc = this.peerConnection.createDataChannel("partymesh-control", {
      ordered: true,
    });
    this.setupControlChannel(dc);

    const offer = await this.peerConnection.createOffer();
    await this.peerConnection.setLocalDescription(offer);

    this.sendSignal({
      type: "offer",
      sdp: offer.sdp,
    });
  }

  public async handleOffer(sdp: string): Promise<void> {
    if (!this.peerConnection || this.isClosed) return;
    this.presence = "connecting";
    this.onStateChange();

    await this.peerConnection.setRemoteDescription(
      new RTCSessionDescription({ type: "offer", sdp })
    );
    this.remoteDescriptionSet = true;
    await this.flushPendingCandidates();

    const answer = await this.peerConnection.createAnswer();
    await this.peerConnection.setLocalDescription(answer);

    this.sendSignal({
      type: "answer",
      sdp: answer.sdp,
    });
  }

  public async handleAnswer(sdp: string): Promise<void> {
    if (!this.peerConnection || this.isClosed) return;

    await this.peerConnection.setRemoteDescription(
      new RTCSessionDescription({ type: "answer", sdp })
    );
    this.remoteDescriptionSet = true;
    await this.flushPendingCandidates();
  }

  public async handleCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (!this.peerConnection || this.isClosed) return;

    if (!this.remoteDescriptionSet) {
      this.pendingCandidates.push(candidate);
      return;
    }

    try {
      await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (err) {
      console.warn("[PartyMesh] Failed to add ICE candidate:", err);
    }
  }

  private async flushPendingCandidates() {
    if (!this.peerConnection) return;
    while (this.pendingCandidates.length > 0) {
      const cand = this.pendingCandidates.shift();
      if (cand) {
        try {
          await this.peerConnection.addIceCandidate(new RTCIceCandidate(cand));
        } catch {
          // ignore stale candidate
        }
      }
    }
  }

  private setupControlChannel(channel: RTCDataChannel) {
    this.controlChannel = channel;
    this.controlChannel.binaryType = "arraybuffer";

    this.controlChannel.onopen = () => {
      this.updateConnectionState();
      this.startHeartbeat();

      // Handshake: Send hello
      this.send({
        type: "partymesh.hello",
        protocol_version: PARTY_MESH_PROTOCOL_VERSION,
        user_id: this.remoteUserId,
        display_name: this.remoteDisplayName,
        space_id: this.spaceId,
        capabilities: ["pocketlan", "swarmdrop"],
        timestamp: Date.now(),
      });
    };

    this.controlChannel.onclose = () => {
      this.updateConnectionState();
      this.stopHeartbeat();
    };

    this.controlChannel.onerror = (err) => {
      console.warn("[PartyMesh] DataChannel error:", err);
      this.updateConnectionState();
    };

    this.controlChannel.onmessage = (event) => {
      this.lastSeenAt = new Date().toISOString();
      if (typeof event.data === "string") {
        this.bytesReceived += event.data.length;
        try {
          const msg = JSON.parse(event.data) as PartyMeshDataChannelMessage;

          // Built-in Heartbeat responder
          if (msg.type === "partymesh.ping") {
            this.send({ type: "partymesh.pong", timestamp: msg.timestamp });
            return;
          } else if (msg.type === "partymesh.pong") {
            this.latencyMs = Math.max(0, Date.now() - msg.timestamp);
            this.onStateChange();
            return;
          } else if (msg.type === "partymesh.hello") {
            // Reply with ack
            this.send({
              type: "partymesh.ack",
              protocol_version: PARTY_MESH_PROTOCOL_VERSION,
              user_id: this.remoteUserId,
              display_name: this.remoteDisplayName,
              space_id: this.spaceId,
              capabilities: ["pocketlan", "swarmdrop"],
              timestamp: Date.now(),
            });
            this.inspectCandidateType();
            return;
          }

          this.onMessage(msg, this);
        } catch {
          // Non-JSON or malformed payload
        }
      }
    };
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.pingInterval = setInterval(() => {
      if (this.isConnected()) {
        this.send({ type: "partymesh.ping", timestamp: Date.now() });
        this.inspectCandidateType();
      }
    }, 15000);
  }

  private stopHeartbeat() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private async inspectCandidateType() {
    if (!this.peerConnection) return;
    try {
      const stats = await this.peerConnection.getStats();
      stats.forEach((report) => {
        if (report.type === "candidate-pair" && report.state === "succeeded") {
          const remoteCandidate = stats.get(report.remoteCandidateId);
          if (remoteCandidate) {
            const cType = remoteCandidate.candidateType;
            if (cType === "relay") {
              this.candidateType = "relay";
              this.presence = "relay_connected";
            } else if (cType === "host" || cType === "srflx" || cType === "prflx") {
              this.candidateType = cType as any;
              this.presence = "directly_connected";
            }
            this.onStateChange();
          }
        }
      });
    } catch {
      // stats error ignored
    }
  }

  private updateConnectionState() {
    if (this.isClosed) {
      this.presence = "disconnected";
      this.onStateChange();
      return;
    }

    const iceState = this.peerConnection?.iceConnectionState;
    const dcState = this.controlChannel?.readyState;

    if (dcState === "open") {
      this.presence = this.candidateType === "relay" ? "relay_connected" : "directly_connected";
    } else if (
      iceState === "failed" ||
      iceState === "disconnected" ||
      iceState === "closed"
    ) {
      this.presence = "disconnected";
    } else if (iceState === "checking" || iceState === "connected") {
      this.presence = "connecting";
    }

    this.onStateChange();
  }

  public send(msg: PartyMeshDataChannelMessage): boolean {
    if (!this.controlChannel || this.controlChannel.readyState !== "open") {
      return false;
    }
    try {
      const payload = JSON.stringify(msg);
      this.controlChannel.send(payload);
      this.bytesSent += payload.length;
      return true;
    } catch (err) {
      console.warn("[PartyMesh] Send failed:", err);
      return false;
    }
  }

  public isConnected(): boolean {
    return (
      this.controlChannel?.readyState === "open" &&
      (this.presence === "directly_connected" || this.presence === "relay_connected")
    );
  }

  public getDiagnostics(): PartyMeshPeerDiagnostics {
    return {
      peer_user_id: this.remoteUserId,
      display_name: this.remoteDisplayName,
      presence: this.presence,
      ice_connection_state: this.peerConnection?.iceConnectionState || "new",
      ice_candidate_type: this.candidateType,
      data_channel_state: this.controlChannel?.readyState || "closed",
      latency_ms: this.latencyMs,
      last_seen_at: this.lastSeenAt,
      bytes_sent: this.bytesSent,
      bytes_received: this.bytesReceived,
    };
  }

  public close(): void {
    if (this.isClosed) return;
    this.isClosed = true;
    this.stopHeartbeat();

    try {
      if (this.controlChannel) {
        this.controlChannel.close();
        this.controlChannel = null;
      }
      if (this.peerConnection) {
        this.peerConnection.close();
        this.peerConnection = null;
      }
    } catch {
      // Ignored
    }

    this.presence = "disconnected";
    this.onStateChange();
  }
}
