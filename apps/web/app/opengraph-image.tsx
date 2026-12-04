import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'Study Room OS — Study with friends, anywhere';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        background: '#0a0a0f',
        color: '#ececf3',
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '80px',
        fontFamily: 'sans-serif',
      }}
    >
      <div
        style={{
          fontSize: 22,
          letterSpacing: '0.18em',
          color: '#22d3ee',
          marginBottom: 24,
        }}
      >
        STUDY ROOM OS
      </div>
      <div style={{ fontSize: 64, fontWeight: 800, lineHeight: 1.1, maxWidth: 920 }}>
        Study with friends, even when you&apos;re not in the same city.
      </div>
      <div style={{ fontSize: 28, color: '#9a9ab0', marginTop: 28, maxWidth: 820 }}>
        Shared whiteboard, live notes, synced Pomodoro timer, focus voice chat, and SM-2 flashcards.
      </div>
    </div>,
    { ...size },
  );
}
