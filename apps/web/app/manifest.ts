import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Study Room OS',
    short_name: 'StudyRoom',
    description:
      'Virtual study rooms with a shared whiteboard, synced Pomodoro timer, live notes, voice chat, and spaced-repetition flashcards.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#0a0a0f',
    theme_color: '#0a0a0f',
    categories: ['education', 'productivity'],
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
    shortcuts: [
      {
        name: 'New Room',
        short_name: 'New Room',
        description: 'Open dashboard to create a study room',
        url: '/dashboard?create=1',
      },
      {
        name: 'Study Cards',
        short_name: 'Study',
        description: 'Review due spaced-repetition flashcards',
        url: '/study',
      },
    ],
  };
}
