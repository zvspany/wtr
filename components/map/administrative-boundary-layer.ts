import { VectorTile, type VectorTileFeature } from "@mapbox/vector-tile";
import L from "leaflet";
import Pbf from "pbf";
import {
  ADMINISTRATIVE_BOUNDARY_TILE_URL,
  getAdministrativeBoundaryStyle,
  type AdministrativeBoundaryOverlayLayer,
} from "@/lib/weather-map-boundaries";

const REGION_NATIVE_MIN_ZOOM = 7;
const REGION_OVERZOOM_LEVEL = 6;
const BOUNDARY_NATIVE_MAX_ZOOM = 8;

function tileUrl(z: number, x: number, y: number) {
  return ADMINISTRATIVE_BOUNDARY_TILE_URL.replace("{z}", z.toString())
    .replace("{x}", x.toString())
    .replace("{y}", y.toString());
}

function drawFeature(
  context: CanvasRenderingContext2D,
  feature: VectorTileFeature,
  layer: AdministrativeBoundaryOverlayLayer,
  scale: number,
  offsetX: number,
  offsetY: number,
) {
  const style = getAdministrativeBoundaryStyle(feature.properties.admin_level, layer);
  if (!style || feature.type !== 2) return;

  context.strokeStyle = style.color;
  context.lineWidth = style.width;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.shadowBlur = 0;

  for (const line of feature.loadGeometry()) {
    if (line.length < 2) continue;
    context.beginPath();
    for (let index = 0; index < line.length; index += 1) {
      const point = line[index];
      const x = offsetX + point.x * scale;
      const y = offsetY + point.y * scale;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
  }
}

async function loadBoundaryFeatures(z: number, x: number, y: number, signal: AbortSignal) {
  const response = await fetch(tileUrl(z, x, y), { mode: "cors", signal });
  if (!response.ok) throw new Error(`OpenStreetMap boundary tile returned ${response.status}.`);
  const vectorTile = new VectorTile(new Pbf(await response.arrayBuffer()));
  const boundaryLayer = vectorTile.layers.boundaries;
  if (!boundaryLayer) return [];
  return Array.from({ length: boundaryLayer.length }, (_, index) => boundaryLayer.feature(index));
}

export class AdministrativeBoundaryLayer extends L.GridLayer {
  private readonly overlayLayer: AdministrativeBoundaryOverlayLayer;
  private readonly tileRequests = new Map<string, AbortController>();

  constructor(overlayLayer: AdministrativeBoundaryOverlayLayer) {
    super({
      maxNativeZoom: 14,
      maxZoom: 16,
      minZoom: 2,
      pane: "weatherAdministrativeBoundaries",
      tileSize: 256,
      updateWhenIdle: true,
    });
    this.overlayLayer = overlayLayer;
    this.on("tileunload", (event: L.TileEvent) => {
      const key = this.tileKey(event.coords);
      this.tileRequests.get(key)?.abort();
      this.tileRequests.delete(key);
    });
  }

  protected createTile(coords: L.Coords, done: L.DoneCallback) {
    const size = this.getTileSize();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const canvas = L.DomUtil.create("canvas", "weather-administrative-boundary-tile") as HTMLCanvasElement;
    canvas.width = size.x * pixelRatio;
    canvas.height = size.y * pixelRatio;
    canvas.style.width = `${size.x}px`;
    canvas.style.height = `${size.y}px`;

    const context = canvas.getContext("2d");
    if (!context) {
      done(new Error("Unable to create the administrative boundary canvas."), canvas);
      return canvas;
    }
    context.scale(pixelRatio, pixelRatio);

    const controller = new AbortController();
    const key = this.tileKey(coords);
    this.tileRequests.set(key, controller);
    void this.renderTile(context, coords, size.x, controller.signal)
      .then(() => done(undefined, canvas))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        done(error instanceof Error ? error : new Error("Unable to render administrative boundaries."), canvas);
      })
      .finally(() => {
        if (this.tileRequests.get(key) === controller) this.tileRequests.delete(key);
      });

    return canvas;
  }

  override onRemove(map: L.Map) {
    for (const controller of this.tileRequests.values()) controller.abort();
    this.tileRequests.clear();
    return super.onRemove(map);
  }

  private async renderTile(context: CanvasRenderingContext2D, coords: L.Coords, tileSize: number, signal: AbortSignal) {
    const drawLevel = (features: VectorTileFeature[], level: number, size = tileSize, offsetX = 0, offsetY = 0) => {
      for (const feature of features) {
        if (Number(feature.properties.admin_level) !== level) continue;
        drawFeature(context, feature, this.overlayLayer, size / feature.extent, offsetX, offsetY);
      }
    };

    if (coords.z === REGION_OVERZOOM_LEVEL) {
      const childScale = 2;
      const childSize = tileSize / childScale;
      const children = Array.from({ length: childScale * childScale }, (_, index) => ({
        x: coords.x * childScale + (index % childScale),
        y: coords.y * childScale + Math.floor(index / childScale),
      }));
      const [currentFeatures, childFeatures] = await Promise.all([
        loadBoundaryFeatures(coords.z, coords.x, coords.y, signal),
        Promise.all(children.map((child) => loadBoundaryFeatures(REGION_NATIVE_MIN_ZOOM, child.x, child.y, signal))),
      ]);

      childFeatures.forEach((features, index) => {
        drawLevel(features, 4, childSize, (index % childScale) * childSize, Math.floor(index / childScale) * childSize);
      });
      drawLevel(currentFeatures, 2);
      return;
    }

    if (coords.z > BOUNDARY_NATIVE_MAX_ZOOM) {
      const scale = 2 ** (coords.z - BOUNDARY_NATIVE_MAX_ZOOM);
      const parentX = Math.floor(coords.x / scale);
      const parentY = Math.floor(coords.y / scale);
      const childX = coords.x - parentX * scale;
      const childY = coords.y - parentY * scale;
      const features = await loadBoundaryFeatures(BOUNDARY_NATIVE_MAX_ZOOM, parentX, parentY, signal);
      const sourceTileSize = tileSize * scale;
      drawLevel(features, 4, sourceTileSize, -childX * tileSize, -childY * tileSize);
      drawLevel(features, 2, sourceTileSize, -childX * tileSize, -childY * tileSize);
      return;
    }

    const currentFeatures = await loadBoundaryFeatures(coords.z, coords.x, coords.y, signal);
    if (coords.z >= REGION_NATIVE_MIN_ZOOM) drawLevel(currentFeatures, 4);
    drawLevel(currentFeatures, 2);
  }

  private tileKey(coords: L.Coords) {
    return `${coords.z}:${coords.x}:${coords.y}`;
  }
}
