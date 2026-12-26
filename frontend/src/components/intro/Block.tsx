const HALF = 26;
const DEPTH = 13;

/** A painted block like those in the 3D chart, standing on 0,0. */
export function Block({ height, color }: { height: number; color: string }) {
  const top = -height - DEPTH;
  return (
    <svg className="block3d" width={HALF * 2 + 40} height={height + DEPTH * 2 + 4} viewBox={`${-HALF} ${top - DEPTH} ${HALF * 2 + 40} ${height + DEPTH * 2 + 4}`} aria-hidden="true">
      <polygon className="block3d-shadow" points={`0,0 28,-8 ${HALF + 28},${-DEPTH - 8} 28,${-DEPTH * 2 - 8} 0,${-DEPTH * 2}`} />
      <polygon style={{ fill: `color-mix(in oklab, ${color} 84%, black)` }} points={`${-HALF},${top} 0,${top + DEPTH} 0,0 ${-HALF},${-DEPTH}`} />
      <polygon style={{ fill: `color-mix(in oklab, ${color} 64%, black)` }} points={`${HALF},${top} 0,${top + DEPTH} 0,0 ${HALF},${-DEPTH}`} />
      <polygon style={{ fill: `color-mix(in oklab, ${color} 88%, white)` }} points={`0,${top - DEPTH} ${HALF},${top} 0,${top + DEPTH} ${-HALF},${top}`} />
    </svg>
  );
}
