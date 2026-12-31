type PluckListener = (payload: { stringId: string; velocity?: number; position?: number }) => void;

class StudioEventBus {
  private pluckListeners = new Set<PluckListener>();

  onPluck(listener: PluckListener): () => void {
    this.pluckListeners.add(listener);
    return () => this.pluckListeners.delete(listener);
  }

  emitPluck(stringId: string, velocity = 0.85, position = 0.5): void {
    for (const listener of this.pluckListeners) {
      listener({ stringId, velocity, position });
    }
  }
}

export const studioEvents = new StudioEventBus();
