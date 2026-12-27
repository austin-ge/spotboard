/** Arrow pointing the way the wind is blowing */
export default function WindArrow({
  directionDeg,
  color,
  className = "w-5 h-5",
}: {
  directionDeg: number;
  color: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      style={{ transform: `rotate(${directionDeg}deg)` }}
      aria-hidden
    >
      <path
        d="M12 2 L12 22 M12 22 L7 17 M12 22 L17 17"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}
