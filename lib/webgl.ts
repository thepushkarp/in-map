/**
 * Whether this browser can create the WebGL 2 context MapLibre needs. Checked before the map is
 * built so an unsupported browser gets an explanation rather than a blank screen.
 */
export function webglAvailable(): boolean {
  const canvas = document.createElement("canvas");
  // getContext returns null when WebGL 2 is off or unsupported; some locked-down browsers throw instead.
  let context: WebGL2RenderingContext | null = null;
  try {
    context = canvas.getContext("webgl2");
  } catch {
    return false;
  }
  if (!context) return false;
  // Release the probe context: browsers allow only a limited number of live WebGL contexts.
  context.getExtension("WEBGL_lose_context")?.loseContext();
  return true;
}
