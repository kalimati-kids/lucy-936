import { NextResponse } from 'next/server';

/**
 * وسيط الموديل ثلاثي الأبعاد.
 *
 * المكتب 3D بيحمّل مجسم GLB من CDN خارجي، وبعض المتصفحات/الشبكات بتمنع
 * الطلب عبر الأصل (CORS أو حجب). المسار ده بيجيب الملف من السيرفر مرة
 * واحدة ويبثه من نفس دومين اللوحة، فالصفحة بتقراه كأنه ملف محلي.
 *
 * المصدر والترخيص: LICENSE-MODELS.md في جذر الريبو.
 */
const SOURCE =
  'https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Models@main/2.0/CesiumMan/glTF-Binary/CesiumMan.glb';

export const revalidate = 86400;

export async function GET() {
  try {
    const res = await fetch(SOURCE, { cache: 'force-cache' });
    if (!res.ok || !res.body) {
      return NextResponse.json({ error: 'model unavailable', status: res.status }, { status: 502 });
    }
    return new NextResponse(res.body, {
      status: 200,
      headers: {
        'Content-Type': 'model/gltf-binary',
        'Cache-Control': 'public, max-age=86400, immutable',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch {
    return NextResponse.json({ error: 'model fetch failed' }, { status: 502 });
  }
}
