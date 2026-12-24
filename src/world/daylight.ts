import { DAY } from '../config';

export interface Daylight {
  /** 0..24. */
  hour: number;
  /** 0 ban ngày, 1 đêm hẳn. */
  night: number;
  /** Mạnh nhất lúc bình minh và hoàng hôn. */
  dusk: number;
  /** Độ cao mặt trời, -1..1; mặt trăng luôn ở phía đối diện. */
  sunHeight: number;
  /** Góc mặt trời trên quỹ đạo, 0 khi mọc và PI khi lặn. */
  sunAngle: number;
}

const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Mặt trời mọc lúc 6 giờ, lặn lúc 18 giờ. */
export function daylightAt(seconds: number): Daylight {
  const hour = (DAY.startHour + (seconds / DAY.seconds) * 24) % 24;
  const sunAngle = ((hour - 6) / 12) * Math.PI;
  const sunHeight = Math.sin(sunAngle);
  return {
    hour, sunAngle, sunHeight,
    night: 1 - smoothstep(-0.3, 0.12, sunHeight),
    dusk: 1 - smoothstep(0, 0.42, Math.abs(sunHeight)),
  };
}

/** Cường độ 0..1 của mặt trời hoặc mặt trăng; bằng 0 ở chân trời nên đổi vai không bị giật. */
export const discStrength = (height: number) => smoothstep(0, 0.28, height);
