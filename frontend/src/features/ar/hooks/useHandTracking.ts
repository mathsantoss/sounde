import { useEffect, useRef, useState } from 'react';
import {
  HandTrackingController,
  type CameraFacingMode,
  type TrackingHandSnapshot,
  type TrackingStatus,
} from '@sounde/ar-engine';

export interface UseHandTrackingOptions {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  facingMode?: CameraFacingMode;
  onHands: (hands: TrackingHandSnapshot[], timestampMs: number) => void;
}

export function useHandTracking({
  videoRef,
  facingMode = 'user',
  onHands,
}: UseHandTrackingOptions) {
  const handsRef = useRef<TrackingHandSnapshot[]>([]);
  const onHandsRef = useRef(onHands);
  onHandsRef.current = onHands;

  const [status, setStatus] = useState<TrackingStatus>({
    phase: 'idle',
    active: false,
    delegate: null,
  });

  useEffect(() => {
    const tracker = new HandTrackingController({
      onStreamReady: (stream) => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      },
      onStatus: (next) => {
        setStatus(next);
      },
      onHands: (hands, timestampMs) => {
        handsRef.current = hands;
        onHandsRef.current(hands, timestampMs);
      },
    });

    void tracker.start({ facingMode });

    return () => {
      tracker.stop();
      handsRef.current = [];
    };
  }, [videoRef, facingMode]);

  return { handsRef, status };
}
