type LEDColor = 'red' | 'green' | 'yellow';

const LED_HEX: Record<LEDColor, string> = {
  red: '#ff3333',
  green: '#33ff33',
  yellow: '#ffcc33',
};

const SIZE = 10;

/** Small glowing status light. `pulse` animates the glow (keyframes in index.css). */
export function StatusLED({ color, pulse = false }: { color: LEDColor; pulse?: boolean }) {
  const hex = LED_HEX[color];
  return (
    <span
      style={{
        display: 'inline-block',
        width: `${SIZE}px`,
        height: `${SIZE}px`,
        borderRadius: '50%',
        background: `radial-gradient(circle at 35% 35%, ${hex}cc, ${hex} 50%, ${hex}88 90%)`,
        border: '1px solid rgba(255,255,255,0.2)',
        boxShadow: `0 0 ${SIZE * 0.4}px ${hex}99`,
        animation: pulse ? 'statusLedPulse 1.5s ease-in-out infinite' : undefined,
      }}
      role="status"
      aria-label={`${color} LED indicator`}
    />
  );
}
