export function SmokeBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-ivory print:hidden"
      style={{
        backgroundImage: [
          "radial-gradient(62% 52% at 8% 4%, rgba(168,201,200,0.32) 0%, rgba(168,201,200,0) 70%)",
          "radial-gradient(56% 48% at 92% 24%, rgba(217,232,231,0.72) 0%, rgba(217,232,231,0) 72%)",
          "radial-gradient(54% 48% at 22% 94%, rgba(168,201,200,0.28) 0%, rgba(168,201,200,0) 72%)",
          "radial-gradient(46% 40% at 52% 48%, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0) 70%)",
        ].join(", "),
      }}
    />
  );
}
