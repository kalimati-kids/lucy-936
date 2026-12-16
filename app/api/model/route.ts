import { NextResponse } from 'next/server';

/**
 * وسيط الموديل ثلاثي الأبعاد.
 *
 * المكتب 3D بيحمّل مجسمات GLB من CDN خارجي، وبعض المتصفحات/الشبكات بتمنع
 * الطلب عبر الأصل (CORS أو حجب). المسار ده بيجيب الملف من السيرفر مرة
 * واحدة ويبثه من نفس دومين اللوحة، فالصفحة بتقراه كأنه ملف محلي.
 *
 * ?m=michelle للنساء، وأي قيمة تانية (أو مفيش) = الموديل الأساسي.
 * المصدر والترخيص: LICENSE-MODELS.md في جذر الريبو.
 */
const SOURCES: Record<string, string> = {
  cesium:
    'https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Models@main/2.0/CesiumMan/glTF-Binary/CesiumMan.glb',
  michelle:
    'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r169/examples/models/gltf/Michelle.glb',
};

export const revalidate = 86400;

export async function GET(req: Request) {
  const key = new URL(req.url).searchParams.get('m') || 'cesium';
  const source = SOURCES[key] || SOURCES.cesium;
  try {
    const res = await fetch(source, { cache: 'force-cache' });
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
