import { Circle, Package, Folder, ImageIcon, Spline, Square, Star, Type, Video, type LucideIcon } from 'lucide-react';
import type { LayerType } from '../core/types';

export const TYPE_ICONS: Record<LayerType, LucideIcon> = { rect: Square, ellipse: Circle, star: Star, text: Type, path: Spline, image: ImageIcon, group: Folder, camera: Video, symbol: Package };

export function TypeIcon({ type, size = 16 }: { type: LayerType; size?: number }) {
  const I = TYPE_ICONS[type];
  return <I size={size} className="ic" />;
}
