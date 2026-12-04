import {
  MAX_PEER_CONNECTIONS,
  PartyMeshDataChannelMessage,
  PartyMeshPeerDiagnostics,
  PeerSignalMessage,
} from "./types";
import { PartyMeshPeerConnection } from "./peer-connection";
import { api } from "../api";

export type MessageSubscriber = (
  msg: PartyMeshDataChannelMessage,
  peer: PartyMeshPeerConnection
) => void;

export type DiagnosticsSubscriber = (
  diags: PartyMeshPeerDiagnostics[]
) => void;

export class PartyMeshManager {
  private spaceId: string;
  private currentUserId: string;
  private sendSignalingMessage: (msg: any) => void;
  private peers: Map<string, PartyMeshPeerConnection> = new Map();
  private cachedIceServers: RTCIceServer[] = [];

  private messageSubscribers: Set<MessageSubscriber> = new Set();
  private diagnosticsSubscribers: Set<DiagnosticsSubscriber> = new Set();

  constructor(
    spaceId: string,
    currentUserId: string,
    sendSignalingMessage: (msg: any) => void
  ) {
    this.spaceId = spaceId;
    this.currentUserId = currentUserId;
    this.sendSignalingMessage = sendSignalingMessage;
  }

  public async initIceServers(): Promise<RTCIceServer[]> {
    if (this.cachedIceServers.length > 0) return this.cachedIceServers;

    try {
      const resp = await api.getIceServers(this.spaceId);
      this.cachedIceServers = resp.ice_servers.map((s) => ({
        urls: s.urls,
        username: s.username || undefined,
        credential: s.credential || undefined,
      }));
    } catch {
      // Fallback STUN
      this.cachedIceServers = [
        { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
      ];
    }
    return this.cachedIceServers;
  }

  public async connectToPeer(
    targetUserId: string,
    targetDisplayName: string
  ): Promise<PartyMeshPeerConnection | null> {
    if (targetUserId === this.currentUserId) return null;

    // Check bounded limit
    const activeConnected = Array.from(this.peers.values()).filter((p) => p.isConnected());
    if (activeConnected.length >= MAX_PEER_CONNECTIONS) {
      console.warn(
        `[PartyMesh] Bounded connection limit reached (${MAX_PEER_CONNECTIONS}). Cannot initiate connection to ${targetDisplayName}.`
      );
      return null;
    }

    let peer = this.peers.get(targetUserId);
    if (peer && peer.isConnected()) {
      return peer;
    }

    const iceServers = await this.initIceServers();

    if (!peer) {
      peer = new PartyMeshPeerConnection(
        this.spaceId,
        targetUserId,
        targetDisplayName,
        iceServers,
        (signal) => {
          this.sendSignalingMessage({
            type: "peer.signal",
            space_id: this.spaceId,
            target_user_id: targetUserId,
            signal,
          });
        },
        (msg, p) => this.handleIncomingData(msg, p),
        () => this.notifyDiagnostics()
      );
      this.peers.set(targetUserId, peer);
    }

    await peer.initiateOffer();
    this.notifyDiagnostics();
    return peer;
  }

  public async handleIncomingSignal(msg: PeerSignalMessage): Promise<void> {
    if (msg.space_id !== this.spaceId) return;
    if (msg.target_user_id !== this.currentUserId) return;

    const senderId = msg.sender_user_id;
    const signal = msg.signal;
    if (!signal) return;

    let peer = this.peers.get(senderId);

    if (signal.type === "offer") {
      // Bounded check for incoming offers
      const activeConnected = Array.from(this.peers.values()).filter((p) => p.isConnected());
      if (!peer && activeConnected.length >= MAX_PEER_CONNECTIONS) {
        console.warn(
          `[PartyMesh] Refusing incoming offer from ${senderId}: connection limit reached.`
        );
        return;
      }

      if (!peer) {
        const iceServers = await this.initIceServers();
        peer = new PartyMeshPeerConnection(
          this.spaceId,
          senderId,
          `Peer (${senderId.slice(0, 6)})`,
          iceServers,
          (sig) => {
            this.sendSignalingMessage({
              type: "peer.signal",
              space_id: this.spaceId,
              target_user_id: senderId,
              signal: sig,
            });
          },
          (dataMsg, p) => this.handleIncomingData(dataMsg, p),
          () => this.notifyDiagnostics()
        );
        this.peers.set(senderId, peer);
      }

      if (signal.sdp) {
        await peer.handleOffer(signal.sdp);
      }
    } else if (signal.type === "answer" && peer) {
      if (signal.sdp) {
        await peer.handleAnswer(signal.sdp);
      }
    } else if (signal.type === "candidate" && peer) {
      if (signal.candidate) {
        await peer.handleCandidate(signal.candidate);
      }
    } else if (signal.type === "disconnect" && peer) {
      peer.close();
      this.peers.delete(senderId);
    }

    this.notifyDiagnostics();
  }

  private handleIncomingData(
    msg: PartyMeshDataChannelMessage,
    peer: PartyMeshPeerConnection
  ) {
    this.messageSubscribers.forEach((sub) => {
      try {
        sub(msg, peer);
      } catch (err) {
        console.warn("[PartyMesh] Message subscriber error:", err);
      }
    });
  }

  public subscribeMessages(sub: MessageSubscriber): () => void {
    this.messageSubscribers.add(sub);
    return () => this.messageSubscribers.delete(sub);
  }

  public subscribeDiagnostics(sub: DiagnosticsSubscriber): () => void {
    this.diagnosticsSubscribers.add(sub);
    sub(this.getDiagnostics());
    return () => this.diagnosticsSubscribers.delete(sub);
  }

  private notifyDiagnostics() {
    const diags = this.getDiagnostics();
    this.diagnosticsSubscribers.forEach((sub) => sub(diags));
  }

  public getDiagnostics(): PartyMeshPeerDiagnostics[] {
    return Array.from(this.peers.values()).map((p) => p.getDiagnostics());
  }

  public broadcastData(msg: PartyMeshDataChannelMessage): number {
    let sentCount = 0;
    this.peers.forEach((peer) => {
      if (peer.isConnected()) {
        const ok = peer.send(msg);
        if (ok) sentCount++;
      }
    });
    return sentCount;
  }

  public sendToPeer(
    targetUserId: string,
    msg: PartyMeshDataChannelMessage
  ): boolean {
    const peer = this.peers.get(targetUserId);
    if (peer && peer.isConnected()) {
      return peer.send(msg);
    }
    return false;
  }

  public getConnectedPeerIds(): string[] {
    const ids: string[] = [];
    this.peers.forEach((peer, id) => {
      if (peer.isConnected()) ids.push(id);
    });
    return ids;
  }

  public disconnectAll(): void {
    this.peers.forEach((peer) => peer.close());
    this.peers.clear();
    this.notifyDiagnostics();
  }
}
