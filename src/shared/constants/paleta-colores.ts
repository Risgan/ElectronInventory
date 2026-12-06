export interface ColorPastelEmpresa {
  id: string;
  nombre: string;
  /** Color principal suave para swatch, puntos e indicadores */
  hex: string;
  /** Fondo pastel muy suave para encabezado contextual y pills */
  bgSoft: string;
  /** Borde suave que combina con bgSoft */
  border: string;
  /** Color de texto oscuro de alto contraste sobre bgSoft */
  text: string;
}

/**
 * Paleta curada de 24 colores pasteles y tonos suaves (cero colores vivos ni chillones)
 * diseñada para distinguir visualmente cada empresa de un contador sin fatiga visual.
 */
export const PALETA_COLORES_EMPRESA: readonly ColorPastelEmpresa[] = [
  { id: 'azul-niebla', nombre: 'Azul Niebla', hex: '#93B5E1', bgSoft: '#EEF4FC', border: '#C7DAF2', text: '#24456E' },
  { id: 'celeste-hielo', nombre: 'Celeste Hielo', hex: '#99CBE0', bgSoft: '#EEF8FC', border: '#C6E4F0', text: '#1F4E63' },
  { id: 'azul-pizarra', nombre: 'Azul Pizarra', hex: '#9FB3C8', bgSoft: '#F0F4F8', border: '#CCD7E3', text: '#2B3F54' },
  { id: 'indigo-suave', nombre: 'Índigo Suave', hex: '#A5B4DE', bgSoft: '#F0F3FC', border: '#CFD8F2', text: '#2C3B69' },
  { id: 'lavanda', nombre: 'Lavanda Clara', hex: '#BCA8E0', bgSoft: '#F5F1FC', border: '#DDD1F2', text: '#423066' },
  { id: 'lila-polvo', nombre: 'Lila Empolvado', hex: '#CFAFD6', bgSoft: '#F9F2FA', border: '#E7D4EB', text: '#54335C' },
  { id: 'malva', nombre: 'Malva Suave', hex: '#D4A8BE', bgSoft: '#FAF1F6', border: '#EBD1DF', text: '#5E2F47' },
  { id: 'rosa-palo', nombre: 'Rosa Palo', hex: '#E3B1B8', bgSoft: '#FDF3F4', border: '#F2D5D9', text: '#6B333B' },
  { id: 'coral-suave', nombre: 'Coral Pastel', hex: '#E6B5A3', bgSoft: '#FDF4F1', border: '#F4D8CE', text: '#6E3B28' },
  { id: 'durazno', nombre: 'Durazno Suave', hex: '#EBC2A4', bgSoft: '#FEF6F0', border: '#F7E0CE', text: '#6E4627' },
  { id: 'albaricoque', nombre: 'Albaricoque', hex: '#ECCE9E', bgSoft: '#FEF8EE', border: '#F7E6CA', text: '#6B4E1E' },
  { id: 'arena-calida', nombre: 'Arena Cálida', hex: '#DDD0B5', bgSoft: '#FAF7F0', border: '#EDE5D3', text: '#594D33' },
  { id: 'crema-trigo', nombre: 'Trigo Suave', hex: '#E2DBAE', bgSoft: '#FBF9EE', border: '#EFEAD0', text: '#5C5528' },
  { id: 'lima-suave', nombre: 'Lima Pastel', hex: '#C7D9A7', bgSoft: '#F5F9EE', border: '#E1ECD0', text: '#3F5422' },
  { id: 'pistacho', nombre: 'Pistacho', hex: '#B3D4AC', bgSoft: '#F1F8F0', border: '#D4E8D0', text: '#2F5428' },
  { id: 'salvia', nombre: 'Verde Salvia', hex: '#A4C8B4', bgSoft: '#EFF7F3', border: '#CCE3D6', text: '#264D39' },
  { id: 'menta', nombre: 'Menta Suave', hex: '#9BD1C4', bgSoft: '#EEF9F6', border: '#C7EAE1', text: '#1E5448' },
  { id: 'aguamarina', nombre: 'Aguamarina', hex: '#96CFD6', bgSoft: '#EEF9FA', border: '#C5E8EC', text: '#1C5159' },
  { id: 'turquesa-niebla', nombre: 'Turquesa Niebla', hex: '#9EC5CC', bgSoft: '#F0F7F8', border: '#CDE2E6', text: '#254C54' },
  { id: 'terracota-suave', nombre: 'Terracota Suave', hex: '#D9B1A0', bgSoft: '#FAF3F0', border: '#ECD7CE', text: '#633B2A' },
  { id: 'taupe', nombre: 'Taupe Elegante', hex: '#C9BEB6', bgSoft: '#F7F5F3', border: '#E3DDD8', text: '#4F453E' },
  { id: 'piedra', nombre: 'Piedra Clara', hex: '#C2C7C2', bgSoft: '#F5F6F5', border: '#DFE2DF', text: '#424742' },
  { id: 'gris-perla', nombre: 'Gris Perla', hex: '#B8C2CC', bgSoft: '#F3F5F7', border: '#D7DEE6', text: '#36414D' },
  { id: 'petroleo-suave', nombre: 'Petróleo Suave', hex: '#8FB2BE', bgSoft: '#EEF5F7', border: '#C5DCE3', text: '#1F4452' }
] as const;

export const COLOR_EMPRESA_DEFAULT_ID = 'azul-niebla';

export function getColorPastelById(id: string | null | undefined): ColorPastelEmpresa {
  return (
    PALETA_COLORES_EMPRESA.find((c) => c.id === id) ?? PALETA_COLORES_EMPRESA[0]
  );
}
