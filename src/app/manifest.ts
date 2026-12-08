import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Fresh Vegetable Ordering',
    short_name: 'FreshVeg',
    description: 'Scan QR, select fresh vegetables, and place your order instantly.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f8faf8',
    theme_color: '#16a34a',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  };
}
