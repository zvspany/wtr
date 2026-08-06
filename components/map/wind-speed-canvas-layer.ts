import L from "leaflet";
import { getWindFieldColor, interpolateWindVector } from "@/lib/weather-map-wind";
import type { WindField } from "@/types/weather-map";

export class WindSpeedCanvasLayer extends L.Layer {
  private map: L.Map | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private field: WindField;
  private opacity: number;
  private renderFrame: number | null = null;

  constructor(field: WindField, opacity: number) {
    super();
    this.field = field;
    this.opacity = opacity;
  }

  onAdd(map: L.Map) {
    this.map = map;
    this.canvas = L.DomUtil.create("canvas", "leaflet-layer weather-wind-field-canvas");
    this.canvas.style.pointerEvents = "none";
    map.getPane("weatherWindField")?.appendChild(this.canvas);
    this.scheduleDraw();
    return this;
  }

  onRemove() {
    if (this.renderFrame !== null) cancelAnimationFrame(this.renderFrame);
    this.renderFrame = null;
    this.canvas?.remove();
    this.canvas = null;
    this.map = null;
    return this;
  }

  getEvents() {
    return {
      moveend: this.handleMoveEnd,
      resize: this.scheduleDraw,
      zoomend: this.handleMoveEnd,
      movestart: this.handleMoveStart,
      zoomstart: this.handleMoveStart,
    };
  }

  setField(field: WindField) {
    this.field = field;
    this.scheduleDraw();
  }

  setOpacity(opacity: number) {
    this.opacity = Math.max(0, Math.min(1, opacity));
    this.scheduleDraw();
  }

  private handleMoveStart = () => {
    if (this.canvas) this.canvas.style.visibility = "hidden";
  };

  private handleMoveEnd = () => {
    if (this.canvas) this.canvas.style.visibility = "visible";
    this.scheduleDraw();
  };

  private scheduleDraw = () => {
    if (this.renderFrame !== null) cancelAnimationFrame(this.renderFrame);
    this.renderFrame = requestAnimationFrame(() => {
      this.renderFrame = null;
      this.draw();
    });
  };

  private draw() {
    if (!this.map || !this.canvas) return;
    const size = this.map.getSize();
    const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(size.x * pixelRatio);
    this.canvas.height = Math.round(size.y * pixelRatio);
    this.canvas.style.width = `${size.x}px`;
    this.canvas.style.height = `${size.y}px`;
    L.DomUtil.setPosition(this.canvas, this.map.containerPointToLayerPoint([0, 0]));
    const context = this.canvas.getContext("2d", { alpha: true });
    if (!context) return;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, size.x, size.y);

    const block = size.x < 700 ? 4 : 3;
    const longitudes = new Array<number>(Math.ceil(size.x / block));
    const latitudes = new Array<number>(Math.ceil(size.y / block));
    for (let x = 0, index = 0; x < size.x; x += block, index += 1) {
      longitudes[index] = this.map.containerPointToLatLng([x + block / 2, size.y / 2]).lng;
    }
    for (let y = 0, index = 0; y < size.y; y += block, index += 1) {
      latitudes[index] = this.map.containerPointToLatLng([size.x / 2, y + block / 2]).lat;
    }

    for (let row = 0; row < latitudes.length; row += 1) {
      for (let column = 0; column < longitudes.length; column += 1) {
        const vector = interpolateWindVector(this.field, longitudes[column], latitudes[row]);
        if (!vector) continue;
        context.fillStyle = getWindFieldColor(vector.speed, this.opacity);
        context.fillRect(column * block, row * block, block + 0.5, block + 0.5);
      }
    }
  }
}
