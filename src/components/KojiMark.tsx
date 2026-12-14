export function KojiMark({ size = 32 }: { size?: number }) {
  return (
    <span
      role="img"
      aria-label="koji"
      style={{
        display: 'inline-block', flexShrink: 0, width: size, height: size,
        background: 'url(/icon.svg?v=kura2) center/cover', borderRadius: '23%',
      }}
    />
  );
}
