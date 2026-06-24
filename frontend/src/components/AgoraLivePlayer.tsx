import { useEffect, useRef, useState } from "react";
import type { IAgoraRTCClient, IRemoteAudioTrack, IRemoteVideoTrack } from "agora-rtc-sdk-ng";

interface AgoraLivePlayerProps {
  appId: string;
  channel: string;
  token: string;
  uid?: number | string | null;
  className?: string;
}

type PlayerState = "connecting" | "waiting" | "playing" | "error";

export default function AgoraLivePlayer({ appId, channel, token, uid = 0, className = "" }: AgoraLivePlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const clientRef = useRef<IAgoraRTCClient | null>(null);
  const videoTrackRef = useRef<IRemoteVideoTrack | null>(null);
  const audioTrackRef = useRef<IRemoteAudioTrack | null>(null);
  const [playerState, setPlayerState] = useState<PlayerState>("connecting");
  const [message, setMessage] = useState("正在连接 Agora 直播...");

  useEffect(() => {
    let disposed = false;

    async function connect() {
      setPlayerState("connecting");
      setMessage("正在连接 Agora 直播...");
      try {
        const AgoraRTC = (await import("agora-rtc-sdk-ng")).default;
        const client = AgoraRTC.createClient({ mode: "live", codec: "h264" });
        clientRef.current = client;
        await client.setClientRole("audience");

        client.on("user-published", async (user, mediaType) => {
          await client.subscribe(user, mediaType);
          if (disposed) {
            return;
          }
          if (mediaType === "video" && user.videoTrack) {
            videoTrackRef.current = user.videoTrack;
            user.videoTrack.play(containerRef.current!, { fit: "contain" });
            setPlayerState("playing");
            setMessage("");
          }
          if (mediaType === "audio" && user.audioTrack) {
            audioTrackRef.current = user.audioTrack;
            user.audioTrack.play();
          }
        });

        client.on("user-unpublished", (_user, mediaType) => {
          if (mediaType === "video") {
            videoTrackRef.current?.stop();
            videoTrackRef.current = null;
            setPlayerState("waiting");
            setMessage("已进入频道，等待机场推流...");
          }
          if (mediaType === "audio") {
            audioTrackRef.current?.stop();
            audioTrackRef.current = null;
          }
        });

        await client.join(appId, channel, token || null, uid ?? null);
        if (!disposed) {
          setPlayerState("waiting");
          setMessage("已进入频道，等待机场推流...");
        }
      } catch (error) {
        if (!disposed) {
          setPlayerState("error");
          setMessage(error instanceof Error ? error.message : "Agora 直播连接失败");
        }
      }
    }

    connect();

    return () => {
      disposed = true;
      videoTrackRef.current?.stop();
      audioTrackRef.current?.stop();
      const client = clientRef.current;
      clientRef.current = null;
      if (client) {
        client.removeAllListeners();
        void client.leave();
      }
    };
  }, [appId, channel, token, uid]);

  return (
    <div className={`relative h-full w-full overflow-hidden bg-black ${className}`}>
      <div ref={containerRef} className="absolute inset-0 h-full w-full" />
      {playerState !== "playing" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 text-center text-xs text-white/70">
          <div className="mb-2 h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-[#3478f6]" />
          <div>{message}</div>
          {playerState === "waiting" && <div className="mt-1 text-[11px] text-white/45">频道：{channel}</div>}
        </div>
      )}
    </div>
  );
}
