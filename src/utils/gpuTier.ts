/**
 * Probes the active WebGL adapter once to detect CPU software rasterizers
 * (e.g. Chrome SwiftShader / Microsoft Basic Render Driver / llvmpipe when
 * browser Hardware Acceleration is disabled) so all 3D canvases automatically
 * drop resolution & MSAA to stay fluid instead of turning into a slideshow.
 */
export interface GpuProfile {
  renderer: string;
  isSoftware: boolean;
  maxPixelRatio: number;
  antialias: boolean;
}

let cachedProfile: GpuProfile | null = null;

export function getGpuProfile(): GpuProfile {
  if (cachedProfile) return cachedProfile;

  let renderer = 'unknown';
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      renderer = ext
        ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
        : String(gl.getParameter(gl.RENDERER));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    renderer = 'unavailable';
  }

  const isSoftware = /swiftshader|llvmpipe|software|basic render|mesa offscreen|warp/i.test(renderer);
  const dpr = window.devicePixelRatio || 1;

  cachedProfile = {
    renderer,
    isSoftware,
    // On software CPU WebGL, 0.72x + no MSAA cuts pixel shading by ~12x!
    // On hardware GPUs, 1.25x cap keeps edges crisp without burning 4K fill-rate.
    maxPixelRatio: isSoftware ? 0.72 : Math.min(dpr, 1.25),
    antialias: !isSoftware,
  };
  return cachedProfile;
}

/**
 * Cleanly releases a Three.js WebGLRenderer's underlying WebGL context on page unmount
 * so route transitions never accumulate orphaned GPU contexts or leak VRAM.
 */
export function releaseWebGLRenderer(renderer: { dispose: () => void; getContext?: () => WebGLRenderingContext | WebGL2RenderingContext }): void {
  try {
    const gl = renderer.getContext?.();
    renderer.dispose();
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    renderer.dispose();
  }
}
