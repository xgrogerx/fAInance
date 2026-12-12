import { CATEGORIES, catLetter } from "@/lib/categories";
import type { CategoryId } from "@/lib/types";

export function CategoryTile({ id, size = 42 }: { id: CategoryId; size?: number }) {
  const c = CATEGORIES[id];
  return (
    <div aria-hidden="true" className="tile" style={{ background: c.bg, color: c.fg, width: size, height: size }}>
      {catLetter(id)}
    </div>
  );
}
