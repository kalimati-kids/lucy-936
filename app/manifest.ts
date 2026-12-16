import type { MetadataRoute } from 'next';
import { BOARD_NAME } from '@/lib/board-config';

/**
 * مانيفست الـPWA — بيخلي اللوحة تتثبّت على شاشة الموبايل وتفتح زي تطبيق
 * مستقل (standalone) من غير متجر. الاسم بيتقرا من board.config.json.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BOARD_NAME,
    short_name: 'Ahmed Media',
    description: 'لوحة شغل شركة أحمد ميديا',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#150d19',
    theme_color: '#150d19',
    lang: 'ar',
    dir: 'rtl',
    icons: [
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  };
}
