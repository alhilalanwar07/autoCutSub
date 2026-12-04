export const CUSTOM_FONT_FAMILY = 'CustomFont';

export type BuiltInFontFamily = 'Poppins' | 'Lato' | 'Montserrat' | 'Anton' | 'BebasNeue';
export type FontFamilyId = BuiltInFontFamily | typeof CUSTOM_FONT_FAMILY;

export interface FontCatalogEntry {
    id: BuiltInFontFamily;
    label: string;
    regularFile: string;
    boldFile: string;
    /** Font hanya memiliki satu bobot (mis. Anton, Bebas Neue) sehingga Bold tidak perlu disintesis. */
    singleWeight: boolean;
}

export const FONT_CATALOG: FontCatalogEntry[] = [
    {
        id: 'Poppins',
        label: 'Poppins',
        regularFile: 'Poppins-Regular.ttf',
        boldFile: 'Poppins-Bold.ttf',
        singleWeight: false,
    },
    {
        id: 'Lato',
        label: 'Lato',
        regularFile: 'Lato-Regular.ttf',
        boldFile: 'Lato-Bold.ttf',
        singleWeight: false,
    },
    {
        id: 'Montserrat',
        label: 'Montserrat ExtraBold',
        regularFile: 'Montserrat-Regular.ttf',
        boldFile: 'Montserrat-ExtraBold.ttf',
        singleWeight: false,
    },
    {
        id: 'Anton',
        label: 'Anton (Viral Impact)',
        regularFile: 'Anton-Regular.ttf',
        boldFile: 'Anton-Regular.ttf',
        singleWeight: true,
    },
    {
        id: 'BebasNeue',
        label: 'Bebas Neue',
        regularFile: 'BebasNeue-Regular.ttf',
        boldFile: 'BebasNeue-Regular.ttf',
        singleWeight: true,
    },
];

function toKey(value: string): string {
    return value
        .trim()
        .toLowerCase()
        .replace(/[\s_-]+/g, '');
}

/**
 * Menormalkan nama font ke salah satu font bawaan (default Poppins) atau font kustom unggahan.
 */
export function normalizeFontFamily(fontFamily: string): FontFamilyId {
    const key = toKey(fontFamily ?? '');
    if (key === toKey(CUSTOM_FONT_FAMILY)) {
        return CUSTOM_FONT_FAMILY;
    }
    const match = FONT_CATALOG.find((entry) => toKey(entry.id) === key);
    return match ? match.id : 'Poppins';
}

export function getFontCatalogEntry(fontFamily: string): FontCatalogEntry | null {
    const id = normalizeFontFamily(fontFamily);
    return FONT_CATALOG.find((entry) => entry.id === id) ?? null;
}

/**
 * Mengembalikan nama berkas TTF di /fonts untuk font bawaan, atau null untuk font kustom unggahan.
 */
export function resolveFontFile(fontFamily: string, bold: boolean): string | null {
    const entry = getFontCatalogEntry(fontFamily);
    if (!entry) {
        return null;
    }
    return bold ? entry.boldFile : entry.regularFile;
}

export function isSingleWeightFont(fontFamily: string): boolean {
    return getFontCatalogEntry(fontFamily)?.singleWeight ?? false;
}
