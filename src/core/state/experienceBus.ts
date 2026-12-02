import type { SceneId } from '@/core/contracts/engine';
import type { DirectionId } from '@/core/contracts/learning';

export type UiSoundKind = 'hover' | 'click' | 'success' | 'warn';

export interface ExperienceEventMap {
  directionHover: DirectionId | null;
  menuToggle: boolean;
  worldTransition: { readonly directionId: DirectionId; readonly label: string };
  sceneReady: { readonly sceneId: SceneId | null };
  examAudioMute: boolean;
  scenarioObjectClicked: { readonly objectId: string };
  scenarioObjectHovered: { readonly objectId: string | null };
  uiSound: UiSoundKind;
}

type EventKey = keyof ExperienceEventMap;
type Listener<K extends EventKey> = (payload: ExperienceEventMap[K]) => void;

class ExperienceEventBus {
  private readonly listeners = new Map<EventKey, Set<Listener<never>>>();

  on<K extends EventKey>(event: K, listener: Listener<K>): () => void {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(event, bucket);
    }
    bucket.add(listener as Listener<never>);
    return () => {
      bucket?.delete(listener as Listener<never>);
    };
  }

  emit<K extends EventKey>(event: K, payload: ExperienceEventMap[K]): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    for (const fn of bucket) {
      (fn as Listener<K>)(payload);
    }
  }
}

export const experienceBus = new ExperienceEventBus();
