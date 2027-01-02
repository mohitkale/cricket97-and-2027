/** Static hosts need not negotiate compression for binary glTF. */
export function productionAsset(path: string) {
  return path.endsWith('.glb') ? path + '.bin' : path.replace(/\.hdr$/, '.bin');
}

export async function unpack(response: Response): Promise<ArrayBuffer> {
  if (!response.ok || !response.body) throw new Error(`Could not load ${response.url}`);
  if (typeof DecompressionStream !== 'undefined') {
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).arrayBuffer();
  }
  const { gunzipSync } = await import('three/addons/libs/fflate.module.js');
  return gunzipSync(new Uint8Array(await response.arrayBuffer())).slice().buffer;
}
