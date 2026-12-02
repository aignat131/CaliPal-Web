'use client'

import type { CSSProperties } from 'react'
import { EQUIPMENT_ICON_SVG, type EquipmentIconName } from '@/lib/equipment/equipmentIconPaths'
import { useLanguage } from '@/lib/context/LanguageContext'

/** Built-in equipment. Ids are stored on trainings — never rename one. */
export const EQUIPMENT_OPTIONS: { id: EquipmentIconName; label: { RO: string; EN: string } }[] = [
  { id: 'rings',         label: { RO: 'Inele',            EN: 'Rings' } },
  { id: 'elastic_bands', label: { RO: 'Benzi elastice',   EN: 'Resistance bands' } },
  { id: 'parallels',     label: { RO: 'Paralele',         EN: 'Parallettes' } },
  { id: 'jump_rope',     label: { RO: 'Coardă de sărit',  EN: 'Jump rope' } },
]

const BY_ID = new Map(EQUIPMENT_OPTIONS.map(o => [o.id as string, o]))

/** Equipment drawing in the current text colour. */
export function EquipmentIcon({ id, size = 16, className, style }: {
  id: EquipmentIconName
  size?: number
  className?: string
  style?: CSSProperties
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 128 128"
      width={size}
      height={size}
      className={`flex-shrink-0 ${className ?? ''}`}
      style={style}
      // Static markup generated from our own icon set (no user input)
      dangerouslySetInnerHTML={{ __html: EQUIPMENT_ICON_SVG[id] }}
    />
  )
}

/** Icon + label for a built-in id; free text (custom equipment) is shown as is. */
export function EquipmentLabel({ value, size = 16 }: { value: string; size?: number }) {
  const { lang } = useLanguage()
  const opt = BY_ID.get(value)
  if (!opt) return <>{value}</>
  return (
    <span className="inline-flex items-center gap-1.5">
      <EquipmentIcon id={opt.id} size={size} />
      {opt.label[lang]}
    </span>
  )
}
