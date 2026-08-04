export type WeatherResponseSource = "network" | "cache";

export interface ResourceSnapshot<T> {
  data: T;
  fetchedAt: string | null;
  responseSource: WeatherResponseSource;
}
